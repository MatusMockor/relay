import { useQuery } from '@tanstack/react-query';
import { calendarKeys, useClient } from '@relay/client/react';

export const useGoogleCalendarOverview = () => {
  const client = useClient();
  return useQuery({
    queryKey: calendarKeys.google(),
    queryFn: () => client.googleCalendarOverview(),
  });
};
