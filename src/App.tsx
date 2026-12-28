import { Component, lazy, Suspense, type ReactNode } from "react";
import { LazyMotion, MotionConfig } from "motion/react";
import { go, usePath } from "./lib/router";
import { Landing } from "./screens/Landing";
import { Join } from "./screens/Join";
import { Oops } from "./screens/Oops";

const NewGame = lazy(() => import("./screens/NewGame"));
const PhoneRoom = lazy(() => import("./stage/PhoneRoom"));
const BigScreen = lazy(() => import("./stage/BigScreen"));
const motionFeatures = () => import("./lib/motion").then((mod) => mod.default);

function Route() {
  const path = usePath();
  const [, page = "", raw = ""] = path.split("/");
  const code = raw.toUpperCase();
  switch (page) {
    case "": return <Landing />;
    case "new": return <NewGame key={raw} kind={raw === "tournament" ? "tournament" : "quick"} />;
    case "j": case "join": return <Join key={code} code={code} />;
    case "play": if (code) return <PhoneRoom key={code} code={code} />; break;
    case "host": if (code) return <BigScreen key={code} code={code} role="host" />; break;
    case "tv": if (code) return <BigScreen key={code} code={code} role="tv" />; break;
  }
  return <Oops title="This floor does not exist" text="The lift has been trying to reach it all week." action="Back to the lobby" onAction={() => go("/")} />;
}

class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() {
    return this.state.broken
      ? <Oops title="Something fell off the wall" text="Your seat is safe. Reload to get back to it." action="Reload" onAction={() => location.reload()} />
      : this.props.children;
  }
}

export function App() {
  return (
    <Boundary>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={motionFeatures} strict>
          <Suspense fallback={<div className="min-h-dvh grid place-items-center machine text-dim">Turning the lights on</div>}><Route /></Suspense>
        </LazyMotion>
      </MotionConfig>
    </Boundary>
  );
}
