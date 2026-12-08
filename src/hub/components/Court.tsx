/**
 * The page behind every hub window: a doubles badminton court seen from above, drawn at true
 * proportions (13.40 × 6.10 m, 1 unit = 1 cm) in hairlines that fade out toward the edges.
 * Purely decorative; it sits fixed behind the window and never takes input.
 */
export function Court() {
  return (
    <div className="court" aria-hidden>
      <svg viewBox="-4 -4 1348 618" fill="none" stroke="currentColor" strokeWidth={1.25} vectorEffect="non-scaling-stroke">
        {/* doubles boundary */}
        <rect x={0} y={0} width={1340} height={610} vectorEffect="non-scaling-stroke" />
        {/* singles sidelines */}
        <path d="M0 46H1340M0 564H1340" vectorEffect="non-scaling-stroke" />
        {/* doubles long service lines */}
        <path d="M76 0V610M1264 0V610" vectorEffect="non-scaling-stroke" />
        {/* short service lines */}
        <path d="M472 0V610M868 0V610" vectorEffect="non-scaling-stroke" />
        {/* centre lines */}
        <path d="M0 305H472M868 305H1340" vectorEffect="non-scaling-stroke" />
        {/* the net */}
        <path d="M670 -4V614" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
