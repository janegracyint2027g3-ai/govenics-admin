// src/components/admin/WorldGeoMap.tsx
// Interactive World Map visualization for Geographic Traffic Intelligence in GOVENICS Navy/Blue/White theme

import React, { useMemo, useState } from "react";

interface GeoEntry {
  name: string;
  value: number;
}

interface WorldGeoMapProps {
  data: GeoEntry[];
}

// Approximate equirectangular coordinates on a 800x400 SVG canvas
const COUNTRY_COORDS: Array<{ pattern: RegExp; x: number; y: number; label: string }> = [
  { pattern: /india|\bin\b|chennai|mumbai|delhi|bengaluru|bangalore|hyderabad|pune|sivakasi|tamil/i, x: 562, y: 212, label: "India" },
  { pattern: /united states|\busa\b|\bus\b|america|new york|california|texas/i, x: 185, y: 158, label: "United States" },
  { pattern: /canada|\bca\b|toronto|vancouver/i, x: 175, y: 112, label: "Canada" },
  { pattern: /brazil|\bbr\b|south america/i, x: 272, y: 278, label: "Brazil" },
  { pattern: /united kingdom|\buk\b|\bgb\b|london|england/i, x: 386, y: 118, label: "United Kingdom" },
  { pattern: /germany|\bde\b|france|europe|netherlands|ireland/i, x: 416, y: 128, label: "Europe" },
  { pattern: /uae|dubai|middle east|saudi|qatar/i, x: 504, y: 196, label: "UAE / MENA" },
  { pattern: /singapore|\bsg\b/i, x: 616, y: 256, label: "Singapore" },
  { pattern: /japan|\bjp\b|tokyo/i, x: 694, y: 156, label: "Japan" },
  { pattern: /australia|\bau\b|sydney|melbourne/i, x: 688, y: 312, label: "Australia" },
  { pattern: /china|\bcn\b|hong kong/i, x: 628, y: 168, label: "China" },
  { pattern: /africa|south africa|nigeria|kenya/i, x: 432, y: 248, label: "Africa" },
];

export const WorldGeoMap: React.FC<WorldGeoMapProps> = ({ data }) => {
  const [hovered, setHovered] = useState<{ name: string; value: number; x: number; y: number } | null>(null);

  const pins = useMemo(() => {
    const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0));
    return data.slice(0, 12).map((d, idx) => {
      const match = COUNTRY_COORDS.find((c) => c.pattern.test(d.name || ""));
      const x = match ? match.x : 400 + ((idx * 53) % 180) - 90;
      const y = match ? match.y : 180 + ((idx * 37) % 90) - 45;
      const r = 6 + Math.round(((Number(d.value) || 0) / maxVal) * 10);
      return { name: d.name, value: Number(d.value) || 0, x, y, r };
    });
  }, [data]);

  const totalVisits = useMemo(
    () => data.reduce((sum, d) => sum + (Number(d.value) || 0), 0),
    [data]
  );

  return (
    <div className="space-y-3">
      <div className="relative w-full h-52 rounded-xl bg-gradient-to-b from-[#F4F8FF] to-[#EAF1FF] border border-blue-100 overflow-hidden">
        <svg viewBox="0 0 800 400" className="w-full h-full">
          <defs>
            <linearGradient id="continentGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BFDBFE" />
              <stop offset="100%" stopColor="#93C5FD" />
            </linearGradient>
          </defs>

          {/* Subtle latitude/longitude grid */}
          {[100, 200, 300].map((y) => (
            <line key={`lat-${y}`} x1="0" y1={y} x2="800" y2={y} stroke="#DBEAFE" strokeDasharray="4 4" />
          ))}
          {[160, 320, 480, 640].map((x) => (
            <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2="400" stroke="#DBEAFE" strokeDasharray="4 4" />
          ))}

          {/* Stylized World Continents in Blue Family */}
          <g fill="url(#continentGrad)" stroke="#60A5FA" strokeWidth="1">
            {/* North America */}
            <path d="M90,75 L220,62 L265,105 L235,162 L195,192 L165,215 L145,195 L110,155 L75,115 Z" />
            {/* Greenland */}
            <path d="M268,36 L325,34 L336,68 L286,78 Z" />
            {/* South America */}
            <path d="M210,222 L272,226 L305,270 L282,340 L248,370 L226,320 L205,260 Z" />
            {/* Europe */}
            <path d="M368,78 L452,72 L478,108 L442,144 L388,148 L364,118 Z" />
            {/* Africa */}
            <path d="M372,162 L462,158 L496,204 L478,278 L434,328 L398,284 L366,216 Z" />
            {/* Asia */}
            <path d="M466,76 L678,72 L732,126 L690,192 L628,225 L562,238 L518,195 L476,146 Z" />
            {/* India Highlight Peninsula */}
            <path d="M545,176 L584,176 L568,236 L552,236 Z" fill="#60A5FA" />
            {/* SE Asia / Indonesia */}
            <path d="M604,242 L658,246 L666,266 L610,264 Z" />
            {/* Australia */}
            <path d="M640,282 L728,278 L742,332 L688,354 L642,326 Z" />
          </g>

          {/* Interactive Traffic Pins */}
          {pins.map((pin) => (
            <g
              key={pin.name}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(pin)}
              onMouseLeave={() => setHovered(null)}
            >
              <circle cx={pin.x} cy={pin.y} r={pin.r + 5} fill="#2457D6" opacity={0.18} />
              <circle
                cx={pin.x}
                cy={pin.y}
                r={pin.r}
                fill="#102D78"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </g>
          ))}
        </svg>

        {hovered && (
          <div
            className="absolute pointer-events-none px-3 py-2 rounded-xl bg-[#0C1B3A] border border-[#1E3A8A] text-white text-xs shadow-lg"
            style={{
              left: `${Math.min(72, Math.max(8, (hovered.x / 800) * 100))}%`,
              top: `${Math.min(68, Math.max(8, (hovered.y / 400) * 100))}%`,
            }}
          >
            <div className="font-bold text-white">{hovered.name}</div>
            <div className="text-[#93C5FD] font-semibold tabular-nums">
              {hovered.value.toLocaleString()} visits ({totalVisits > 0 ? Math.round((hovered.value / totalVisits) * 100) : 0}%)
            </div>
          </div>
        )}
      </div>

      {/* Top Countries Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {data.slice(0, 4).map((g) => (
          <div key={g.name} className="px-2.5 py-1.5 rounded-lg bg-[#F4F8FF] border border-blue-100 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#0C1B3A] truncate">{g.name}</span>
            <span className="font-extrabold text-[#2457D6] tabular-nums ml-1">{g.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
