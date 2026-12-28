/** The rooftop sign. One letter is always about to go. */
export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`logo logo-${size}`} role="img" aria-label="Office After Dark">
      <span className="logo-top" aria-hidden>OFFICE</span>
      <span className="logo-main" aria-hidden>AFTER D<i>A</i>RK</span>
    </span>
  );
}
