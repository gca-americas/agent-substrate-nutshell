/**
 * Decorative animated stage backdrop shared across workshop views.
 *
 * Hidden from the accessibility tree and never receives pointer events.
 * Motion is driven by CSS variables in index.css (.ambience*).
 */
export interface AmbienceProps {
  beam?: boolean;
}

export const Ambience = ({ beam = false }: AmbienceProps) => (
  <div className="ambience" aria-hidden="true">
    <div className="ambience__blob ambience__blob--red" />
    <div className="ambience__blob ambience__blob--purple" />
    <div className="ambience__blob ambience__blob--cyan" />
    {beam && <div className="ambience__beam" />}
    <div className="ambience__grid" />
    <div className="ambience__grain" />
  </div>
);

export default Ambience;
