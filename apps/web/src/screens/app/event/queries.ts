import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  EventDetail,
  EventReport,
  EventSummary,
  ExpenseRow,
  IncomeRow,
  RegistrationRow,
} from '@clearmoot/shared';
import { api } from '../../../lib/api';
import { useToast } from '../kit';
import { describeError } from './shared';

export function useEvent(id: string) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: () => api.get<EventDetail>(`/events/${id}`),
  });
}

export function useRegistrations(id: string) {
  return useQuery({
    queryKey: ['registrations', id],
    queryFn: () => api.get<RegistrationRow[]>(`/events/${id}/registrations`),
  });
}

export function useReport(id: string) {
  return useQuery({
    queryKey: ['report', id],
    queryFn: () => api.get<EventReport>(`/events/${id}/report`),
  });
}

export function useExpenses(id: string) {
  return useQuery({
    queryKey: ['expenses', id],
    queryFn: () => api.get<ExpenseRow[]>(`/events/${id}/expenses`),
  });
}

export function useIncomes(id: string) {
  return useQuery({
    queryKey: ['incomes', id],
    queryFn: () => api.get<IncomeRow[]>(`/events/${id}/incomes`),
  });
}

/**
 * After a registration changes: put the fresh row in the list, then refresh
 * the counts and money that depend on it.
 */
export function useRegistrationChanged(eventId: string) {
  const qc = useQueryClient();
  return useCallback(
    (row: RegistrationRow) => {
      qc.setQueryData<RegistrationRow[]>(['registrations', eventId], (rows) => {
        if (!rows) return rows;
        return rows.some((r) => r.id === row.id)
          ? rows.map((r) => (r.id === row.id ? row : r))
          : [row, ...rows];
      });
      qc.invalidateQueries({ queryKey: ['registrations', eventId] });
      qc.invalidateQueries({ queryKey: ['event', eventId] });
      qc.invalidateQueries({ queryKey: ['events'] });
      qc.invalidateQueries({ queryKey: ['report', eventId] });
    },
    [qc, eventId],
  );
}

/** After an expense or income changes: refresh its list and the report. */
export function useMoneyChanged(eventId: string) {
  const qc = useQueryClient();
  return useCallback(
    (kind: 'expenses' | 'incomes') => {
      qc.invalidateQueries({ queryKey: [kind, eventId] });
      qc.invalidateQueries({ queryKey: ['report', eventId] });
    },
    [qc, eventId],
  );
}

export function useEvents() {
  return useQuery({
    queryKey: ['events'],
    queryFn: () => api.get<EventSummary[]>('/events'),
  });
}

/** Copy an event (with its budget) as a draft and open it in the editor. */
export function useDuplicateEvent() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: string) => api.post<EventDetail>(`/events/${id}/duplicate`),
    onSuccess: (copy) => {
      qc.setQueryData(['event', copy.id], copy);
      qc.invalidateQueries({ queryKey: ['events'] });
      toast('Copy saved as a draft.');
      navigate(`/app/events/${copy.id}/edit?copy=1`);
    },
    onError: (err) => toast({ message: describeError(err), tone: 'error' }),
  });
}
