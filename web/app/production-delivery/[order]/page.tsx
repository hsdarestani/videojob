"use client";

import { useParams } from "next/navigation";
import { PrivateVideoPreview } from "../../video";

export default function ProductionDeliveryPreview() {
  const { order } = useParams<{order:string}>();
  const valid = /^[1-9][0-9]{0,17}$/.test(order);
  return <main className="liveRoom card">
    <h1>VideoJob production</h1>
    {valid ? <PrivateVideoPreview en id={order} label="Preview inspected delivery"
      source={`/api/production/delivery/${order}/index.m3u8`} /> : <p>Invalid production request.</p>}
  </main>;
}
