/** How every chart paints the years it skips: striped, where an era is an even band, so the last era never runs into them. */
export function GapHatch({ id }: { id: string }): React.ReactElement {
   return <pattern id={id} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M1 0V7" stroke="var(--zone-gap)" strokeWidth={2} /></pattern>;
}
