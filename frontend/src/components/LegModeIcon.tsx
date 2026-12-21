import React from 'react';
import { Bike, Bus, Footprints, Ship, Train, TrainFront } from 'lucide-react';

export const LegModeIcon: React.FC<{ mode: string; size?: number }> = ({ mode, size = 12 }) => {
  switch (mode.toUpperCase()) {
    case 'WALK':
      return <Footprints size={size} />;
    case 'BICYCLE':
      return <Bike size={size} />;
    case 'BUS':
      return <Bus size={size} />;
    case 'RAIL':
      return <TrainFront size={size} />;
    case 'SUBWAY':
      return <Train size={size} />;
    case 'FERRY':
      return <Ship size={size} />;
    default:
      return <Train size={size} />;
  }
};
