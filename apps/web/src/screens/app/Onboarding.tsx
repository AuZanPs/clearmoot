import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CommunitySummary, Me } from '@clearmoot/shared';
import { api, ApiRequestError, fieldErrors } from '../../lib/api';
import { slugify } from '../../lib/format';
import { useMe } from '../../lib/me';
import { Button, TextArea, TextField, useDocumentTitle } from '../../components/ui';
import { ErrorNotice, siteHost } from './event/shared';
import { RetryState, Skeleton } from './kit';

/** First stop after sign-up: name the community. */
export function Onboarding() {
  useDocumentTitle('Create your community');
  const { data: me, isPending, isError, error, refetch, isFetching } = useMe();
  if (isPending)
    return (
      <div
        className="wrap wrap--reading"
        style={{ paddingBlock: '48px 72px' }}
        role="status"
        aria-label="Loading"
      >
        <Skeleton width={120} height={12} />
        <Skeleton width="80%" height={32} style={{ marginTop: 14 }} />
        <Skeleton height={44} radius={8} style={{ marginTop: 40 }} />
        <Skeleton height={44} radius={8} style={{ marginTop: 20 }} />
      </div>
    );
  if (isError && !me)
    return (
      <div className="wrap wrap--reading" style={{ paddingBlock: '48px 72px' }}>
        <h1 className="page-title" style={{ marginBottom: 16 }}>
          Could not load your account
        </h1>
        <RetryState onRetry={() => refetch()} retrying={isFetching}>
          <ErrorNotice error={error} />
        </RetryState>
      </div>
    );
  if (!me) return <Navigate to="/signup" replace />;
  if (me.community) return <Navigate to="/app" replace />;
  return <OnboardingForm firstName={me.user.name.split(' ')[0] ?? ''} />;
}

function OnboardingForm({ firstName }: { firstName: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: () =>
      api.post<CommunitySummary>('/communities', {
        name: name.trim(),
        slug,
        city: city.trim(),
        bio: bio.trim(),
      }),
    onSuccess: async (community) => {
      qc.setQueryData<Me | null>(['me'], (old) => (old ? { ...old, community } : old));
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate('/app', { replace: true });
    },
  });

  const serverErrors = fieldErrors(create.error);
  const slugTaken =
    create.error instanceof ApiRequestError && create.error.status === 409
      ? create.error.message || 'That address is taken. Try another one.'
      : undefined;
  const errors: Record<string, string | undefined> = {
    ...serverErrors,
    ...local,
    slug: local.slug ?? serverErrors.slug ?? slugTaken,
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = 'Enter your community name, at least 2 characters.';
    if (slug.length < 3) next.slug = 'Use at least 3 characters.';
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      next.slug = 'Use lowercase letters, numbers, and hyphens only.';
    setLocal(next);
    if (Object.keys(next).length === 0) create.mutate();
    else
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
  }

  return (
    <div className="wrap wrap--reading" style={{ paddingBlock: '48px 72px' }}>
      <p className="eyebrow">Step 1 of 1</p>
      <h1 className="page-title" style={{ marginTop: 8 }}>
        {firstName ? `Welcome, ${firstName}. ` : ''}What is your community called?
      </h1>
      <p className="lede" style={{ marginTop: 12 }}>
        Your events, participants, and money reports all live under this name. You can change
        everything later.
      </p>

      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-col gap-5"
        style={{ marginTop: 32 }}
      >
        <TextField
          label="Community name"
          placeholder="Rawamangun Morning Runners"
          value={name}
          autoFocus
          maxLength={80}
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
        <TextField
          label="Page address"
          value={slug}
          maxLength={48}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={errors.slug}
          hint={
            <>
              Your public page:{' '}
              <span className="tabular" style={{ overflowWrap: 'anywhere' }}>
                {siteHost()}/c/{slug || 'community-name'}
              </span>
            </>
          }
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(slugify(e.target.value));
          }}
        />
        <TextField
          label="City"
          placeholder="East Jakarta"
          value={city}
          maxLength={60}
          error={errors.city}
          onChange={(e) => setCity(e.target.value)}
        />
        <TextArea
          label="About (optional)"
          placeholder="A sentence or two about your community. Shown on your public page."
          value={bio}
          maxLength={280}
          rows={3}
          error={errors.bio}
          hint={`${bio.length}/280`}
          onChange={(e) => setBio(e.target.value)}
        />

        {create.error && !Object.keys(serverErrors).length && !slugTaken ? (
          <ErrorNotice error={create.error} />
        ) : null}

        <div>
          <Button type="submit" size="lg" pending={create.isPending} block>
            Create community
          </Button>
        </div>
      </form>
    </div>
  );
}
