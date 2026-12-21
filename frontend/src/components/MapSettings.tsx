import React from 'react';
import type { MapTheme } from '../lib/stopPlatforms';
import { TRANSPORT_MODES, type ModeFlags, type TransportMode } from '../lib/modes';

/** One labelled switch of the phone's Map sheet. */
export const SheetChip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({
  active, onClick, children,
}) => (
  <button type="button" className="sheet-chip" aria-pressed={active} onClick={onClick}>
    {children}
  </button>
);

export const SheetGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="sheet-group" aria-label={title}>
    <h2>{title}</h2>
    <div className="sheet-chips">{children}</div>
  </section>
);

const MODE_NAMES: Record<TransportMode, string> = {
  tram: 'Trams',
  bus: 'Buses',
  metro: 'Metro',
  train: 'Trains',
  ferry: 'Ferries',
};

/** What ModeToggles is on a desktop, with words in place of the icons. */
export const ModeSettings: React.FC<{
  modes: ModeFlags;
  onToggle: (mode: TransportMode, on: boolean) => void;
}> = ({ modes, onToggle }) => (
  <SheetGroup title="Vehicles">
    {TRANSPORT_MODES.map((mode) => (
      <SheetChip key={mode} active={modes[mode]} onClick={() => onToggle(mode, !modes[mode])}>
        {MODE_NAMES[mode]}
      </SheetChip>
    ))}
  </SheetGroup>
);

interface ViewSettingsProps {
  mapTheme: MapTheme;
  setMapTheme: (theme: MapTheme) => void;
  satelliteAvailable: boolean;
  is3D: boolean;
  setIs3D: (on: boolean) => void;
  always3DVehicles: boolean;
  setAlways3DVehicles: (on: boolean) => void;
  showRoutes: boolean;
  setShowRoutes: (on: boolean) => void;
  showRainRadar: boolean;
  setShowRainRadar: (on: boolean) => void;
}

/** What ViewToggles is on a desktop, with words in place of the icons. */
export const ViewSettings: React.FC<ViewSettingsProps> = (props) => (
  <>
    <SheetGroup title="Style">
      <SheetChip active={props.mapTheme === 'light'} onClick={() => props.setMapTheme('light')}>Light</SheetChip>
      <SheetChip active={props.mapTheme === 'dark'} onClick={() => props.setMapTheme('dark')}>Dark</SheetChip>
      {props.satelliteAvailable && (
        <SheetChip active={props.mapTheme === 'satellite'} onClick={() => props.setMapTheme('satellite')}>Aerial</SheetChip>
      )}
    </SheetGroup>
    <SheetGroup title="Show">
      <SheetChip active={props.showRoutes} onClick={() => props.setShowRoutes(!props.showRoutes)}>Route lines</SheetChip>
      <SheetChip active={props.showRainRadar} onClick={() => props.setShowRainRadar(!props.showRainRadar)}>Rain</SheetChip>
      <SheetChip active={props.is3D} onClick={() => props.setIs3D(!props.is3D)}>3D map</SheetChip>
      <SheetChip active={props.always3DVehicles} onClick={() => props.setAlways3DVehicles(!props.always3DVehicles)}>
        3D vehicles
      </SheetChip>
    </SheetGroup>
  </>
);
