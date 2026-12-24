import p from "@/components/night/profile.module.css";

export default function PlayerDetailLoading() {
  return (
    <div className="ns-pad" style={{ paddingTop: 220 }}>
      <div className={p.skel} style={{ height: 260 }} />
      <div className={p.skel} style={{ height: 56, marginTop: 22 }} />
      <div className={p.sumc}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 84 }} />)}
      </div>
    </div>
  );
}
