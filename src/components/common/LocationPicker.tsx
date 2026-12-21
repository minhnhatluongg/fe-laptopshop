import { useEffect, useRef, useState } from "react";

/* ──────────────────────────────────────────────────────────────────────────
 * LocationPicker — bản đồ tương tác (Leaflet + OpenStreetMap, nạp từ CDN).
 * Kéo ghim hoặc click để chọn vị trí chính xác; gọi onPick(lat, lng).
 * Dùng để sửa sai số của định vị trình duyệt trên desktop (WiFi/IP).
 * ────────────────────────────────────────────────────────────────────────── */

const LEAFLET_VER = "1.9.4";
const CDN = `https://unpkg.com/leaflet@${LEAFLET_VER}/dist`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LeafletNS = any;
let leafletPromise: Promise<LeafletNS> | null = null;

function loadLeaflet(): Promise<LeafletNS> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector("link[data-leaflet]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `${CDN}/leaflet.css`;
      link.setAttribute("data-leaflet", "1");
      document.head.appendChild(link);
    }
    const script = document.createElement("script");
    script.src = `${CDN}/leaflet.js`;
    script.async = true;
    script.onload = () => {
      const L = w.L;
      // Sửa đường dẫn icon mặc định (nếu không sẽ mất ghim khi bundle)
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: `${CDN}/images/marker-icon-2x.png`,
        iconUrl: `${CDN}/images/marker-icon.png`,
        shadowUrl: `${CDN}/images/marker-shadow.png`,
      });
      resolve(L);
    };
    script.onerror = reject;
    document.body.appendChild(script);
  });
  return leafletPromise;
}

const HCMC: [number, number] = [10.7769, 106.7009];

export function LocationPicker({
  lat,
  lng,
  onPick,
}: {
  lat?: number | null;
  lng?: number | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletNS>(null);
  const markerRef = useRef<LeafletNS>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Init map once
  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !elRef.current || mapRef.current) return;
        const start: [number, number] = [lat ?? HCMC[0], lng ?? HCMC[1]];
        const map = L.map(elRef.current).setView(start, lat != null ? 16 : 13);
        L.tileLayer(`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, {
          maxZoom: 19,
          attribution: "© OpenStreetMap",
        }).addTo(map);

        const marker = L.marker(start, { draggable: true }).addTo(map);
        marker.on("dragend", () => {
          const p = marker.getLatLng();
          onPick(p.lat, p.lng);
        });
        map.on("click", (e: LeafletNS) => {
          marker.setLatLng(e.latlng);
          onPick(e.latlng.lat, e.latlng.lng);
        });

        mapRef.current = map;
        markerRef.current = marker;
        setReady(true);
        setTimeout(() => map.invalidateSize(), 150);
      })
      .catch(() => setFailed(true));

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recenter when lat/lng prop changes (geolocation / chọn gợi ý)
  useEffect(() => {
    if (!ready || lat == null || lng == null) return;
    markerRef.current?.setLatLng([lat, lng]);
    mapRef.current?.setView([lat, lng], 16);
  }, [lat, lng, ready]);

  if (failed) {
    return (
      <div className="flex h-64 items-center justify-center bg-gray-50 text-theme-sm text-gray-400 dark:bg-gray-900">
        Không tải được bản đồ. Vui lòng nhập địa chỉ thủ công.
      </div>
    );
  }

  return (
    <div className="relative">
      <div ref={elRef} className="h-64 w-full" />
      <div className="pointer-events-none absolute bottom-2 left-2 z-[400] rounded-md bg-black/60 px-2 py-1 text-[11px] text-white">
        Kéo ghim hoặc chạm vào bản đồ để chọn đúng vị trí
      </div>
    </div>
  );
}
