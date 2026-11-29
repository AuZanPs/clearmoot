import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PLANS,
  type CommunitySettingsInput,
  type CommunitySummary,
  type Me,
  type MemberRow,
} from '@clearmoot/shared';
import { api, ApiRequestError, fieldErrors } from '../../lib/api';
import { formatDateShort } from '../../lib/format';
import { DeleteIcon, ExternalIcon, ShieldIcon, UserAddIcon } from '../../components/icons';
import { Badge, Button, Notice, TextArea, TextField, useDocumentTitle } from '../../components/ui';
import { ConfirmDialog, ErrorNotice, siteHost, useSession } from './event/shared';
import {
  initials,
  PageHead,
  plural,
  RetryState,
  SkeletonList,
  useToast,
} from './kit';

/** One PATCH per section, so each save says exactly what it saved. */
function useSaveCommunity(done: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: CommunitySettingsInput) => api.patch<CommunitySummary>('/community', body),
    onSuccess: (community) => {
      qc.setQueryData<Me | null>(['me'], (old) => (old ? { ...old, community } : old));
      qc.invalidateQueries({ queryKey: ['me'] });
      toast(done);
    },
  });
}

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'transfer', label: 'Bank transfer' },
  { id: 'midtrans', label: 'Online payment' },
  { id: 'organizers', label: 'Organizers' },
] as const;

export function Settings() {
  useDocumentTitle('Settings');
  const { me, community } = useSession();
  return (
    <div className="wrap wrap--reading">
      <PageHead
        title="Settings"
        sub="Your community's profile, how participants pay, and who helps you run events."
      />
      <nav className="org-settings-nav" aria-label="Settings sections">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`}>
            {s.label}
          </a>
        ))}
      </nav>
      <div className="flex flex-col" style={{ gap: 48 }}>
        <ProfileSection community={community} />
        <ManualSection community={community} />
        <MidtransSection community={community} />
        <MembersSection community={community} meId={me.user.id} />
      </div>
    </div>
  );
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="org-settings-section">
      <h2 id={`${id}-title`} className="section-title">
        {title}
      </h2>
      {intro ? (
        <div className="small muted" style={{ marginTop: 6 }}>
          {intro}
        </div>
      ) : null}
      <div style={{ marginTop: 20 }}>{children}</div>
    </section>
  );
}

function SaveRow({ pending, dirty }: { pending: boolean; dirty: boolean }) {
  return (
    <div className="row row--wrap" style={{ gap: 12 }}>
      <Button type="submit" pending={pending} disabled={!dirty}>
        Save
      </Button>
      <span className="small muted" aria-live="polite">
        {dirty ? 'Unsaved changes' : ''}
      </span>
    </div>
  );
}

function ProfileSection({ community }: { community: CommunitySummary }) {
  const save = useSaveCommunity('Profile saved.');
  const [name, setName] = useState(community.name);
  const [city, setCity] = useState(community.city);
  const [bio, setBio] = useState(community.bio);
  const errors = fieldErrors(save.error);
  const dirty =
    name.trim() !== community.name ||
    city.trim() !== community.city ||
    bio.trim() !== community.bio;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate({ name: name.trim(), city: city.trim(), bio: bio.trim() });
  }

  return (
    <Section
      id="profile"
      title="Community profile"
      intro={
        <>
          Shown on your public page,{' '}
          <a
            href={`/c/${community.slug}`}
            target="_blank"
            rel="noreferrer"
            className="org-link org-num"
            style={{ fontWeight: 500, whiteSpace: 'normal', overflowWrap: 'anywhere' }}
          >
            {siteHost()}/c/{community.slug}
            <ExternalIcon size={14} className="faint" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <TextField
          label="Community name"
          value={name}
          maxLength={80}
          error={errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="City"
          value={city}
          maxLength={60}
          error={errors.city}
          onChange={(e) => setCity(e.target.value)}
        />
        <TextArea
          label="About"
          value={bio}
          rows={3}
          maxLength={280}
          error={errors.bio}
          hint={`${bio.length}/280`}
          onChange={(e) => setBio(e.target.value)}
        />
        {save.error && !Object.keys(errors).length ? <ErrorNotice error={save.error} /> : null}
        <SaveRow pending={save.isPending} dirty={dirty} />
      </form>
    </Section>
  );
}

function ManualSection({ community }: { community: CommunitySummary }) {
  const save = useSaveCommunity('Bank transfer details saved.');
  const [info, setInfo] = useState(community.manualPaymentInfo);
  const errors = fieldErrors(save.error);
  const dirty = info.trim() !== community.manualPaymentInfo;

  return (
    <Section
      id="transfer"
      title="Bank transfer details"
      intro="Shown to participants of events paid by bank transfer, right before they upload their proof."
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ manualPaymentInfo: info.trim() });
        }}
      >
        <TextArea
          label="Bank account or QRIS"
          placeholder={
            'BCA 1234567890, account name Siti Rahma (treasurer)\nOr scan the QRIS on the event poster, then upload your proof.'
          }
          value={info}
          rows={5}
          maxLength={600}
          error={errors.manualPaymentInfo}
          hint="Include the bank name, account number, and account holder. For a static QRIS, say where participants can find it."
          onChange={(e) => setInfo(e.target.value)}
        />
        {save.error && !Object.keys(errors).length ? <ErrorNotice error={save.error} /> : null}
        <SaveRow pending={save.isPending} dirty={dirty} />
      </form>
    </Section>
  );
}

function MidtransSection({ community }: { community: CommunitySummary }) {
  const save = useSaveCommunity('Midtrans settings saved.');
  const [replacing, setReplacing] = useState(!community.midtransConnected);
  const [serverKey, setServerKey] = useState('');
  const [clientKey, setClientKey] = useState(community.midtransClientKey);
  const [production, setProduction] = useState(community.midtransProduction);
  const errors = fieldErrors(save.error);
  const planAllows = PLANS[community.effectivePlan].limits.autoPayments;
  const dirty =
    serverKey.trim() !== '' ||
    clientKey.trim() !== community.midtransClientKey ||
    production !== community.midtransProduction;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body: CommunitySettingsInput = {
      midtransClientKey: clientKey.trim(),
      midtransProduction: production,
    };
    if (serverKey.trim()) body.midtransServerKey = serverKey.trim();
    save.mutate(body, {
      onSuccess: (c) => {
        setServerKey('');
        setReplacing(!c.midtransConnected);
      },
    });
  }

  return (
    <Section
      id="midtrans"
      title="Online payment with Midtrans"
      intro={
        <>
          Participant payments go straight to your own Midtrans account, never through
          Clearmoot. Find the keys in your Midtrans dashboard under Settings, then Access Keys.
          Sandbox keys are fine for trying it out.
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="row row--wrap" style={{ gap: 8 }}>
          {community.midtransConnected ? (
            <Badge tone="positive">Connected</Badge>
          ) : (
            <Badge>Not connected</Badge>
          )}
          {community.midtransConnected ? (
            <Badge plain>{community.midtransProduction ? 'Production' : 'Sandbox'}</Badge>
          ) : null}
        </div>

        {!planAllows ? (
          <Notice>
            Online payment works on the {PLANS.community.name} and {PLANS.pro.name} plans. You can
            save your keys now.{' '}
            <Link to="/app/billing" className="org-link">
              See plans
            </Link>
          </Notice>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {replacing ? (
            <TextField
              label="Server key"
              type="password"
              value={serverKey}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={production ? 'Mid-server-…' : 'SB-Mid-server-…'}
              error={errors.midtransServerKey}
              hint={
                <span className="row" style={{ gap: 6, alignItems: 'flex-start' }}>
                  <ShieldIcon size={16} />
                  Stored encrypted. It is never shown again after you save.
                </span>
              }
              onChange={(e) => setServerKey(e.target.value)}
            />
          ) : (
            <div className="field">
              <span className="field__label">Server key</span>
              <div className="row row--between row--wrap" style={{ minHeight: 44 }}>
                <span className="muted small">Saved. Hidden for your security.</span>
                <Button variant="secondary" onClick={() => setReplacing(true)}>
                  Replace server key
                </Button>
              </div>
            </div>
          )}
          <TextField
            label="Client key"
            value={clientKey}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={production ? 'Mid-client-…' : 'SB-Mid-client-…'}
            error={errors.midtransClientKey}
            onChange={(e) => setClientKey(e.target.value)}
          />
          <label className="checkbox">
            <input
              type="checkbox"
              checked={production}
              onChange={(e) => setProduction(e.target.checked)}
            />
            <span>
              <span style={{ fontWeight: 600 }}>Production mode</span>
              <span className="small muted" style={{ display: 'block' }}>
                Turn off to use sandbox keys. In sandbox, payments are only simulated.
              </span>
            </span>
          </label>
          {save.error && !Object.keys(errors).length ? <ErrorNotice error={save.error} /> : null}
          <SaveRow pending={save.isPending} dirty={dirty} />
        </form>
      </div>
    </Section>
  );
}

/* ─── Organizers (extra admins) ────────────────────────────────── */

function MembersSection({ community, meId }: { community: CommunitySummary; meId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const isOwner = community.role === 'owner';
  const plan = PLANS[community.effectivePlan];
  const cap = plan.limits.extraAdmins;
  const members = useQuery({
    queryKey: ['members'],
    queryFn: () => api.get<MemberRow[]>('/community/members'),
  });
  const [email, setEmail] = useState('');
  const [removing, setRemoving] = useState<MemberRow | null>(null);

  const admins = (members.data ?? []).filter((m) => m.role === 'admin');
  const full = admins.length >= cap;

  const invite = useMutation({
    mutationFn: () => api.post<MemberRow>('/community/members', { email: email.trim() }),
    onSuccess: (row) => {
      qc.setQueryData<MemberRow[]>(['members'], (rows) => (rows ? [...rows, row] : [row]));
      qc.invalidateQueries({ queryKey: ['members'] });
      setEmail('');
      toast(`${row.name} can now help run your events.`);
    },
  });

  const remove = useMutation({
    mutationFn: (m: MemberRow) => api.del<{ ok: boolean }>(`/community/members/${m.userId}`),
    onSuccess: async (_, m) => {
      setRemoving(null);
      if (m.userId === meId) {
        // Leaving: the workspace no longer belongs to this person.
        await qc.invalidateQueries({ queryKey: ['me'] });
        return;
      }
      qc.setQueryData<MemberRow[]>(['members'], (rows) => rows?.filter((r) => r.userId !== m.userId));
      qc.invalidateQueries({ queryKey: ['members'] });
      toast(`${m.name} was removed.`);
    },
  });

  const inviteErrors = fieldErrors(invite.error);
  const inviteError =
    inviteErrors.email ??
    (invite.error instanceof ApiRequestError &&
    ['no_account', 'has_community', 'not_found'].includes(invite.error.code)
      ? invite.error.message
      : undefined);

  return (
    <Section
      id="organizers"
      title="Organizers"
      intro={
        cap === 0
          ? `On the ${plan.name} plan you run things on your own. Add organizers on the ${PLANS.community.name} plan (${PLANS.community.limits.extraAdmins}) or the ${PLANS.pro.name} plan (${PLANS.pro.limits.extraAdmins}).`
          : `Organizers can manage events, participants, money, and the report. The ${plan.name} plan includes ${plural(cap, 'organizer')} besides the owner.`
      }
    >
      <div className="flex flex-col gap-5">
        {members.isPending ? (
          <SkeletonList rows={2} label="Loading organizers" />
        ) : members.isError ? (
          <RetryState onRetry={() => members.refetch()} retrying={members.isFetching}>
            <ErrorNotice error={members.error} />
          </RetryState>
        ) : (
          <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {members.data.map((m) => {
              const self = m.userId === meId;
              const canRemove = m.role === 'admin' && (isOwner || self);
              return (
                <li key={m.userId} className="org-member">
                  <span className="app-avatar app-avatar--lg app-avatar--quiet" aria-hidden="true">
                    {initials(m.name)}
                  </span>
                  <div className="org-member__main">
                    <div className="org-member__name">
                      <span style={{ overflowWrap: 'anywhere' }}>{m.name}</span>
                      {self ? <span className="small muted">(you)</span> : null}
                      <Badge tone={m.role === 'owner' ? 'ink' : 'neutral'} plain>
                        {m.role === 'owner' ? 'Owner' : 'Organizer'}
                      </Badge>
                    </div>
                    <div className="org-member__email">
                      {m.email}
                      {m.role === 'admin' ? ` · added ${formatDateShort(m.createdAt)}` : ''}
                    </div>
                  </div>
                  {canRemove ? (
                    <button
                      type="button"
                      className="org-icon-btn org-icon-btn--danger"
                      aria-label={self ? 'Leave this community' : `Remove ${m.name}`}
                      onClick={() => setRemoving(m)}
                    >
                      <DeleteIcon />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {isOwner ? (
          cap === 0 ? (
            <Notice>
              Want a co-organizer or treasurer on board?{' '}
              <Link to="/app/billing" className="org-link">
                See plans
              </Link>
            </Notice>
          ) : (
            <form
              noValidate
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (email.trim()) invite.mutate();
              }}
            >
              <div className="org-invite">
                <TextField
                  label="Add an organizer by email"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@example.com"
                  value={email}
                  disabled={full}
                  error={inviteError}
                  hint="They need a Clearmoot account first. Ask them to sign up, then add the email they used."
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (invite.error) invite.reset();
                  }}
                />
                <Button type="submit" pending={invite.isPending} disabled={full || !email.trim()}>
                  <UserAddIcon />
                  Add
                </Button>
              </div>
              {full && !members.isPending ? (
                <p className="small muted" style={{ margin: 0 }}>
                  You have used all {plural(cap, 'organizer seat')} on the {plan.name} plan.
                  {community.effectivePlan !== 'pro' ? (
                    <>
                      {' '}
                      <Link to="/app/billing" className="org-link">
                        Upgrade for more
                      </Link>
                    </>
                  ) : null}
                </p>
              ) : null}
              {invite.error && !inviteError ? <ErrorNotice error={invite.error} /> : null}
            </form>
          )
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            Only the owner can add or remove organizers.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={removing?.userId === meId ? 'Leave this community?' : `Remove ${removing?.name ?? ''}?`}
        confirmLabel={removing?.userId === meId ? 'Leave community' : 'Remove organizer'}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => {
          setRemoving(null);
          remove.reset();
        }}
      >
        {removing?.userId === meId
          ? `You will lose access to ${community.name}'s events, participants, and money. The owner can add you back.`
          : `${removing?.name ?? 'They'} will lose access to ${community.name}'s events right away. Nothing they recorded is deleted.`}
      </ConfirmDialog>
    </Section>
  );
}
