"use client";

import { useParams } from "next/navigation";
import { PrivateVideoPreview } from "../../video";

export default function ModerationPreview() {
  const { asset } = useParams<{ asset: string }>();
  const valid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(asset);
  return <main className="card">
    <h1>VideoJob moderation</h1>
    {valid
      ? <PrivateVideoPreview id={asset} en label="Play held video"
          source={`/api/moderation/media/${asset}/index.m3u8`} />
      : <p>Invalid video reference.</p>}
  </main>;
}
