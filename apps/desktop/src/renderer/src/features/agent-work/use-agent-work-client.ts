import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { type AgentWorkClient, createAgentWorkClient } from './agent-work-client';

export const useAgentWorkClient = (): AgentWorkClient | null => {
  const { bridge } = useAppContext().platform;
  return useMemo(() => (bridge === null ? null : createAgentWorkClient(bridge)), [bridge]);
};
