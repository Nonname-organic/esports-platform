"use client";

import { useState } from "react";
import { Plus, Trash2, Loader2, ExternalLink } from "lucide-react";
import a from "@/components/night/acct.module.css";
import { useSponsors, useCreateSponsor, useDeleteSponsor } from "@/features/sponsors/hooks/use-sponsors";
import { ImageUpload } from "@/components/image-upload";

const inputCls = "ns-inp";

export function SponsorEditor({ teamId }: { teamId: string }) {
  const { data: sponsors, isLoading } = useSponsors(teamId);
  const create = useCreateSponsor(teamId);
  const remove = useDeleteSponsor(teamId);

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("");
  const [logo, setLogo] = useState("");

  const add = () => {
    if (!name.trim()) return;
    create.mutate(
      { name: name.trim(), url: url.trim() || undefined, sponsor_type: type.trim() || undefined, logo_url: logo || undefined, display_order: sponsors?.length ?? 0 },
      { onSuccess: () => { setName(""); setUrl(""); setType(""); setLogo(""); } },
    );
  };

  return (
    <div className="mt-4">
      {isLoading ? (
        <div className="h-16 animate-pulse rounded-[18px] bg-white/5" />
      ) : (
        (sponsors ?? []).map((s) => (
          <div key={s.id} className={a.lrow}>
            <span className={a.tlg} style={{ background: "#fff", color: "#0b0918" }} aria-hidden>
              {s.logo_url ? <img src={s.logo_url} alt="" /> : s.name.slice(0, 2)}
            </span>
            <div className={a.inf}>
              <b className={a.t}>{s.name}</b>
              <p className="truncate">{s.sponsor_type ?? "スポンサー"}{s.url ? ` · ${s.url}` : ""}</p>
            </div>
            <button type="button" onClick={() => remove.mutate(s.id)} disabled={remove.isPending} className={a.btnNo} data-icon aria-label={`${s.name}を削除`}>
              <Trash2 aria-hidden />
            </button>
          </div>
        ))
      )}

      {/* 追加フォーム */}
      <div className="ns-form mt-5">
        <div className={a.frow2}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="スポンサー名 *" aria-label="スポンサー名" className={inputCls} />
          <input value={type} onChange={(e) => setType(e.target.value)} placeholder="種別（title/gold等）" aria-label="種別" className={inputCls} />
        </div>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL（任意）" aria-label="URL" className={inputCls} />
        <ImageUpload value={logo} onChange={setLogo} purpose="team_logo" label="ロゴ（任意）" aspectRatio="square" />
        <div>
          <button type="button" onClick={add} disabled={!name.trim() || create.isPending} className="ns-btn-line">
            {create.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Plus aria-hidden />} スポンサーを追加
          </button>
        </div>
        {create.isError && <p role="alert" className="ns-ferr">{create.error instanceof Error ? create.error.message : "追加に失敗しました"}</p>}
      </div>
    </div>
  );
}
