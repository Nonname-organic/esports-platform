import pf from "@/components/night/profile.module.css";

export default function MatchDetailLoading() {
  return (
    <div className="ns-wrap" style={{ paddingTop: 34, paddingBottom: 110 }} aria-busy="true">
      <div className={pf.skel} style={{ height: 16, width: 220 }} />
      <div className={pf.skel} style={{ height: 260, marginTop: 200, borderRadius: 22 }} />
      <div className={pf.skel} style={{ height: 56, marginTop: 22, borderRadius: 18 }} />
      <div className={pf.skel} style={{ height: 300, marginTop: 22, borderRadius: 22 }} />
    </div>
  );
}
