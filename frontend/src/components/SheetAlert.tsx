import React from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import type { Alert } from '../types';

interface SheetAlertProps {
  /** Sorted worst first, and never empty. */
  alerts: Alert[];
  open: boolean;
  onToggle: () => void;
}

/** A sheet's alerts in one line; `AlertList` holds them in full. */
export const SheetAlert: React.FC<SheetAlertProps> = ({ alerts, open, onToggle }) => (
  <button
    type="button"
    className={`m-sheet__alert severity-${alerts[0].severityLevel.toLowerCase()}`}
    aria-expanded={open}
    onClick={onToggle}
  >
    <AlertTriangle size={18} aria-hidden="true" />
    <span className="m-sheet__alert-text">
      {open ? (alerts.length === 1 ? '1 alert' : `${alerts.length} alerts`) : alerts[0].headerText}
    </span>
    {!open && alerts.length > 1 && <span>+{alerts.length - 1}</span>}
    {open ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
  </button>
);
