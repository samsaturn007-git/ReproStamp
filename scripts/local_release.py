#!/usr/bin/env python3
"""Prepare, run, and back up the verified ReproStamp release on this machine."""

import argparse
import fcntl
import hashlib
import os
import signal
import socket
import subprocess
import tarfile
import time
import urllib.error
import urllib.request
from contextlib import ExitStack, contextmanager
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TAG = "hosted-demo-rc.1"
SHA = "9d901abc608496284590b2caf63d5d98c7d8f0b6"
RELEASE = ROOT / ".reprostamp" / f"local-release-{TAG}"
DATA = RELEASE / ".reprostamp" / "prd03"
READY = DATA / "local-release-ready"
PYTHON = RELEASE / ".venv" / "bin" / "python"
CONTROL = (PYTHON, "-m", "reprostamp.control")
DEFAULT_PORT = 3100
API = "http://127.0.0.1:8000"


def environment(port: int = DEFAULT_PORT) -> dict[str, str]:
    env = os.environ.copy()
    for name in ("REPROSTAMP_DATABASE_URL", "REPROSTAMP_REGISTRY"):
        env.pop(name, None)
    return env | {
        "REPROSTAMP_ORIGIN": f"http://127.0.0.1:{port}", "REPROSTAMP_DATA": str(DATA),
        "REPROSTAMP_API_PORT": "8000",
        "NEXT_TELEMETRY_DISABLED": "1",
    }


def run(*args, **kwargs):
    return subprocess.run(args, cwd=RELEASE, env=environment(), check=True, **kwargs)


def compose(*args):
    # Match the checkout-specific project name used in the tagged setup script.
    project = "reprostamp-prd03-" + hashlib.sha256(os.fsencode(RELEASE)).hexdigest()[:12]
    return ("docker", "compose", "--project-name", project, "--env-file", os.devnull,
            "--file", RELEASE / "compose.prd03.yml", *args)


@contextmanager
def release_lock():
    RELEASE.parent.mkdir(exist_ok=True)
    with (RELEASE.parent / ".local-release.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("Stop the running local release before preparing or backing it up.") from None
        yield


@contextmanager
def postgres(*, start: bool = True):
    already_running = run(*compose("ps", "--status", "running", "-q", "postgres"), capture_output=True).stdout.strip()
    try:
        if start:
            run(*compose("up", "--wait", "--wait-timeout", "60", "postgres"))
        yield
    finally:
        if not already_running:
            run(*compose("stop", "postgres"))


def check_revision(*, prepared: bool):
    if not RELEASE.is_dir() or (prepared and not READY.is_file()):
        raise RuntimeError("Run 'python3 scripts/local_release.py prepare' first.")
    if run("git", "rev-parse", "HEAD", capture_output=True, text=True).stdout.strip() != SHA:
        raise RuntimeError(f"The local release directory must remain at {SHA}.")
    run("git", "diff", "--exit-code", "HEAD", "--")


def prepare():
    if not RELEASE.exists():
        # Check the local tag before running any code from the clone.
        resolved = subprocess.check_output(
            ["git", "-C", ROOT, "rev-parse", f"{TAG}^{{commit}}"], text=True,
        ).strip()
        if resolved != SHA:
            raise RuntimeError(f"Fetch the verified {TAG} tag at {SHA} before preparing the release.")
        subprocess.run(
            ["git", "clone", "--no-local", "--branch", TAG, "--single-branch", ROOT, RELEASE],
            check=True,
        )
    check_revision(prepared=False)
    READY.unlink(missing_ok=True)
    run("./scripts/setup.sh", "--all-browsers")
    run(PYTHON, "scripts/prepare-checkout.py")
    run(PYTHON, "scripts/prepare_fixture.py", "shipping")
    with postgres(start=False):
        run(PYTHON, "scripts/setup_prd03.py", "--release")
        run(*CONTROL, "migrate")
        run("npm", "--prefix", "dashboard", "run", "build")
        check_revision(prepared=False)
    READY.touch()
    print(f"Prepared {TAG} ({SHA}) at {RELEASE}", flush=True)


def stop(process: subprocess.Popen):
    if process.poll() is None:
        os.killpg(process.pid, signal.SIGTERM)
        try:
            process.wait(timeout=35)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()


def check_processes(processes):
    for name, process in processes.items():
        if (code := process.poll()) is not None:
            raise RuntimeError(f"{name} exited with status {code}. See the service output above.")


def wait_for_services(processes, origin: str):
    deadline = time.monotonic() + 45
    for url in (API + "/api/v1/openapi.json", origin + "/"):
        while time.monotonic() < deadline:
            check_processes(processes)
            try:
                with urllib.request.urlopen(url, timeout=2) as response:
                    if response.status == 200:
                        break
            except OSError:
                time.sleep(0.25)
        else:
            raise RuntimeError(f"Service did not respond at {url}.")


def serve(port: int):
    check_revision(prepared=True)
    if not 1024 <= port <= 65535 or port == 8000:
        raise RuntimeError("Choose a dashboard port from 1024 to 65535 that differs from the API port 8000.")
    env = environment(port)
    origin = env["REPROSTAMP_ORIGIN"]
    for listen_port in (port, 8000):
        with socket.socket() as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(("127.0.0.1", listen_port))
            except OSError as error:
                raise RuntimeError(f"Local port {listen_port} is already in use.") from error
    with postgres(), ExitStack() as stack:
        run(*CONTROL, "migrate")
        commands = {
            "API": (*CONTROL, "serve"),
            "worker": (*CONTROL, "worker"),
            "dashboard": ("node", "dashboard/node_modules/next/dist/bin/next", "start", "dashboard",
                          "--hostname", "127.0.0.1", "--port", str(port)),
        }
        processes = {}
        for name, command in commands.items():
            process = subprocess.Popen(command, cwd=RELEASE, env=env, start_new_session=True)
            processes[name] = process
            stack.callback(stop, process)
        wait_for_services(processes, origin)
        print(f"Dashboard: {origin}\nOwner password file: {DATA / 'owner-password'}", flush=True)
        while True:
            check_processes(processes)
            time.sleep(0.5)


def backup(destination: Path):
    check_revision(prepared=True)
    destination = destination.resolve()
    destination.mkdir(mode=0o700)
    with postgres():
        pg = compose("exec", "-T", "postgres")
        identity = ("--username", "reprostamp", "--dbname", "reprostamp")
        active = run(
            *pg, "psql", *identity, "--no-psqlrc", "--tuples-only", "--no-align", "--command",
            "SELECT count(*) FROM runs WHERE state IN ('queued', 'running', 'cancelling')",
            capture_output=True, text=True,
        ).stdout.strip()
        if active != "0":
            raise RuntimeError("Resume the local release, let pending runs finish, then stop it and retry the backup.")
        with (destination / "database.dump").open("wb") as dump:
            run(*pg, "pg_dump", *identity, "--format=custom", "--no-owner", "--no-privileges", stdout=dump)
        with tarfile.open(destination / "evidence.tar.gz", "w:gz") as archive:
            if (DATA / "runs").exists():
                archive.add(DATA / "runs", arcname="runs")
        (destination / "release.sha").write_text(SHA + "\n", encoding="ascii")
        with (destination / "SHA256SUMS").open("w", encoding="ascii") as checksums:
            for name in ("database.dump", "evidence.tar.gz", "release.sha"):
                with (destination / name).open("rb") as source:
                    digest = hashlib.file_digest(source, "sha256").hexdigest()
                checksums.write(f"{digest}  {name}\n")
    print(f"Local backup: {destination}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("prepare", help="install and build the exact verified release")
    sub.add_parser("serve", help="run the private owner dashboard on loopback").add_argument(
        "--port", type=int, default=DEFAULT_PORT, help=f"dashboard port (default {DEFAULT_PORT})",
    )
    sub.add_parser("backup", help="save an idle release's database and evidence together").add_argument(
        "destination", type=Path,
    )
    args = parser.parse_args()

    def terminate(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, terminate)
    try:
        with release_lock():
            if args.command == "prepare":
                prepare()
            elif args.command == "serve":
                serve(args.port)
            else:
                backup(args.destination)
    except KeyboardInterrupt:
        print("Local release stopped.", flush=True)
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Local release: {error}\n")


if __name__ == "__main__":
    main()
