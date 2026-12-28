import { CREWS } from "../../shared/crews";

const P: Record<string, React.ReactNode> = {
  owl: <path fillRule="evenodd" d="M4 3l5 3h6l5-3v11c0 5-3 8-8 8s-8-3-8-8zm4.5 4a3 3 0 1 0 .01 0zm7 0a3 3 0 1 0 .01 0zM12 12l1.5 2.500h-3z" />,
  cup: <path fillRule="evenodd" d="M3 8h14v2h1.500a3.5 3.5 0 0 1 0 7H16c-1 3-3 4-6 4-5 0-7-3-7-7zm14 4v3h1.500a1.5 1.5 0 0 0 0-3zM7 2h2v4H7zm4 0h2v4h-2z" />,
  bell: <path d="M12 2a7 7 0 0 1 7 7v6l2 3H3l2-3V9a7 7 0 0 1 7-7zM9 19h6a3 3 0 0 1-6 0z" />,
  leaf: <path d="M21 3c0 11-4 16-11 16-1 0-2 0-3-.500L5 22l-2-1 3-5C3 9 9 3 21 3zM8 15c2-4 5-6 8-7-4 1-7 3-9 6z" />,
  printer: <path fillRule="evenodd" d="M6 2h12v5H6zM3 8h18v9h-3v-3H6v3H3zm14 2v2h2v-2zM7 15h10v7l-2.5-1.500L12 22l-2.5-1.500L7 22z" />,
  badge: <path fillRule="evenodd" d="M6 1h3l3 5 3-5h3l-4 7h5v14H5V8h5zm6 9a2.5 2.5 0 1 0 .01 0zM8 19h8c0-3-2-4-4-4s-4 1-4 4z" />,
  chair: <path d="M7 2h10l1 9H6zM4 12h16v3h-7v3l6 2v2H5v-2l6-2v-3H4z" />,
  stapler: <path d="M3 9l14-5c3-1 5 1 4 4l-1 3H7zM2 13h20v3H2zM2 18h20v3H2z" />,
  plug: <path d="M8 1h2v6H8zm6 0h2v6h-2zM5 8h14v4c0 3-2 5-5 5.500V23h-4v-5.500C7 17 5 15 5 12z" />,
  mic: <path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10h2c0 7 10 7 10 0h2c0 5-3 7-6 7.500V20h4v2H7v-2h4v-2.500C8 17 5 15 5 10zM3 2l19 18-1.5 1.500L1.5 3.500z" />,
  note: <path fillRule="evenodd" d="M3 3h18v12l-6 6H3zm3 4v2h12V7zm0 4v2h12v-2zm0 4v2h6v-2z" />,
  key: <path fillRule="evenodd" d="M8 3a6 6 0 0 1 5.6 8L22 19v3h-4v-2h-2v-2h-2l-3.5-3.500A6 6 0 1 1 8 3zM7 6a2 2 0 1 0 .01 0z" />,
  exit: <path fillRule="evenodd" d="M2 4h20v16H2zm11 2a1.5 1.5 0 1 0 .01 0zM8 9l-2 3 1.5 1L9 11h1.500L9 14l-3 3 1.5 1 3.5-3 2 1v3h2v-4l-2-2 1-2 1 1h3v-2h-2l-2-2z" />,
  umbrella: <path d="M11 1h2v2c5 0 9 4 9 9-3-2-5-2-7 0l-2-1v8a3 3 0 0 1-6 0h2a1 1 0 0 0 2 0v-8l-2 1c-2-2-4-2-7 0 0-5 4-9 9-9z" />,
  fork: <path d="M5 1h1.500v7H8V1h1.500v7H11V1h1v9a3 3 0 0 1-2 3v10H7V13a3 3 0 0 1-2-3zM15 1c4 1 5 5 5 12h-2v10h-3z" />,
  moon: <path d="M14 2a10 10 0 1 0 8 14A9 9 0 0 1 14 2zM19 3l1 2.5 2.5 1L20 7.5 19 10l-1-2.5-2.5-1 2.5-1z" />,
};
export function Emblem({ crew, className, size }: { crew: number; className?: string; size?: number }) {
  const c = CREWS[crew]!;
  return <svg viewBox="0 0 24 24" className={className} width={size} height={size} fill={c.color} aria-hidden>{P[c.emblem]}</svg>;
}
