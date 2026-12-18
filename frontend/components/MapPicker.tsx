'use client';

// A map to drop a pin for a delivery address. Uses free OpenStreetMap tiles through Leaflet,
// so no paid maps account or API key is needed. The pin is all the server needs to work out
// the delivery distance (Haversine formula, see backend/src/orders/delivery-pricing.ts).
import 'leaflet/dist/leaflet.css';
import { useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import { LocateFixed } from 'lucide-react';

export interface Pin {
  latitude: number;
  longitude: number;
}

const KIGALI: [number, number] = [-1.9441, 30.0619];

function ClickToPin({ onPick }: { onPick: (pin: Pin) => void }) {
  const map = useMapEvents({
    click: (e) => {
      // Mouse-wheel zoom starts off, so scrolling down the page never gets stuck zooming the map.
      // Once the person clicks the map, the wheel zooms it until the pointer leaves the map.
      map.scrollWheelZoom.enable();
      onPick({ latitude: Number(e.latlng.lat.toFixed(6)), longitude: Number(e.latlng.lng.toFixed(6)) });
    },
    mouseout: () => map.scrollWheelZoom.disable(),
  });
  return null;
}

export default function MapPicker({
  value,
  onChange,
  label = 'Delivery pin',
  place = 'where the order should be delivered',
}: {
  value: Pin | null;
  onChange: (pin: Pin) => void;
  label?: string;
  place?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [mapKey, setMapKey] = useState(0);

  const useMyLocation = () => {
    if (!navigator.geolocation) return setGeoError('This browser cannot share its location. Tap the map instead.');
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({ latitude: Number(pos.coords.latitude.toFixed(6)), longitude: Number(pos.coords.longitude.toFixed(6)) });
        setMapKey((k) => k + 1); // re-centre the map on the new pin
        setLocating(false);
      },
      () => {
        setGeoError(`Could not get your location. Tap the map ${place} instead.`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{label}</p>
        <button type="button" onClick={useMyLocation} disabled={locating}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-semibold hover:border-ink disabled:opacity-50">
          <LocateFixed className="size-4" aria-hidden /> {locating ? 'Finding you…' : 'Use my location'}
        </button>
      </div>
      {/* isolate: Leaflet's layers use z-index 400-1000; this keeps them under the sticky header. */}
      <div className="isolate h-64 overflow-hidden rounded-lg border border-line" aria-label={`Map: tap ${place}`} role="application">
        <MapContainer key={mapKey} center={value ? [value.latitude, value.longitude] : KIGALI} zoom={value ? 15 : 12}
          scrollWheelZoom={false} className="h-full w-full">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
          <ClickToPin onPick={onChange} />
          {value && <CircleMarker center={[value.latitude, value.longitude]} radius={10} pathOptions={{ color: '#c2410c', fillOpacity: 0.6 }} />}
        </MapContainer>
      </div>
      <p className="text-sm text-muted" aria-live="polite">
        {value ? `Pin set at ${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}. Tap the map again to move it.` : `Tap the map ${place}.`}
        {' '}Zoom with the + and − buttons, two fingers, or the mouse wheel after clicking the map.
      </p>
      {geoError && <p className="text-sm text-danger">{geoError}</p>}
    </div>
  );
}
