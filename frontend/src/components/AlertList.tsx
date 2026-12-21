import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { Alert } from '../types';

/** The alerts affecting a stop or a line, in full. */
export const AlertList: React.FC<{ alerts: Alert[] }> = ({ alerts }) => (
  <div className="stop-alerts-list">
    {alerts.map((alert, idx) => (
      <div key={idx} className={`stop-alert severity-${alert.severityLevel.toLowerCase()}`}>
        <h4 className="stop-alert-title">{alert.headerText}</h4>
        {alert.descriptionText && (
          <p className="stop-alert-desc">{alert.descriptionText}</p>
        )}
        {alert.url && (
          <a
            href={alert.url}
            target="_blank"
            rel="noopener noreferrer"
            className="stop-alert-link"
          >
            Official Info <ExternalLink size={8} />
          </a>
        )}
      </div>
    ))}
  </div>
);
