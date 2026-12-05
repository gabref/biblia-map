export function LifeBar({ x1, x2, y, height, color, opacity = 1, bornKnown, diedKnown, fade = 20, hollow }: {
   x1: number; x2: number; y: number; height: number; color: string; opacity?: number;
   bornKnown: boolean; diedKnown: boolean; fade?: number; hollow?: boolean;
}): React.ReactElement {
   function edge(x: number, direction: number, known: boolean) {
      if (known) return <line x1={x} x2={x} y1={y - height} y2={y + height} stroke={color} strokeWidth={1.2} />;
      return [ 0.45, 0.25, 0.1 ].map((alpha, i) => <rect key={i}
         x={x + direction * i * (fade - 4) / 2 - (direction < 0 ? 4 : 0)} y={y - height / 2}
         width={4} height={height} fill={color} opacity={alpha} />);
   }
   return <g opacity={opacity}>
      <rect x={x1} y={y - height / 2} width={Math.max(0, x2 - x1)} height={height}
         fill={hollow ? 'none' : color} stroke={hollow ? color : undefined} strokeWidth={1.5} />
      {edge(x1, -1, bornKnown)}{edge(x2, 1, diedKnown)}
   </g>;
}
