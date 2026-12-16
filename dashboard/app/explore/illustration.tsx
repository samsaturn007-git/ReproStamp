export function Illustration({ verified, failed }: { verified: boolean; failed: boolean }) {
  return (
    <svg aria-hidden="true" className="illustration" viewBox="0 0 390 210" fill="none">
      <defs>
        <pattern id="mesh" width="60" height="32" patternUnits="userSpaceOnUse">
          <path d="M0 16 30 0 60 16 30 32Z" stroke="#c4cefa" strokeWidth=".8" />
        </pattern>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".6" stopColor="white" />
        </linearGradient>
        <mask id="grid">
          <rect width="390" height="210" fill="url(#fade)" />
        </mask>
        <linearGradient id="lid" x2=".85" y2="1">
          <stop stopColor="#94c2ff" />
          <stop offset=".5" stopColor="#5578ff" />
          <stop offset="1" stopColor="#3844db" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#98acff" />
          <stop offset=".5" stopColor="#3f62f9" />
          <stop offset="1" stopColor="#142ab3" />
        </linearGradient>
        <path id="tile" d="M-82 0Q-89 -5 -80 -10L-10 -48Q0 -53 10 -48L80 -10Q89 -5 82 0L10 40Q0 45 -10 40Z" />
        <path id="wall" d="M-85 -5V6Q-85 10 -80 13L-10 52Q0 57 10 52L80 13Q85 10 85 6V-5Z" />
      </defs>
      <rect width="390" height="210" fill="url(#mesh)" mask="url(#grid)" />
      <path
        d="M60 144 151 96M270 96 360 144M270 80 390 16M180 144 90 192"
        stroke="#829dfa"
        strokeDasharray="4 4"
      />
      {[60, 360, 90].map((x, i) => (
        <circle key={x} cx={x} cy={i === 2 ? 192 : 144} r="4" fill="#6888ff" stroke="white" />
      ))}
      {[134, 107, 80].map((y, i) => (
        <g key={y} transform={`translate(210 ${y})`}>
          <use href="#wall" fill={i === 2 ? "url(#edge)" : "#a5baff"} stroke="#7894fa" />
          <use href="#tile" fill={i === 2 ? "url(#lid)" : "#e3ecff"} stroke="white" strokeWidth="1.5" />
          <path d="M52 20 69 11" stroke="#e5f3ff" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      {verified ? (
        <path
          d="M180 77 207 92 240 63"
          stroke="white"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d={failed ? "M189 65 231 88M231 65 189 88" : "M189 76H231"}
          stroke="white"
          strokeWidth="9"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
