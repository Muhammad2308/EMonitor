import React from 'react';
import { ElectionMonitoring } from '../Observer/ElectionMonitoring';

/**
 * Keep the dashboard and navigation's /report entry on the same validated
 * incident workflow as live monitoring. The previous standalone form used
 * hard-coded category IDs and saved locally without uploading its promised
 * evidence, which could create reports the server could not accept.
 */
export const IncidentForm: React.FC = () => <ElectionMonitoring />;
