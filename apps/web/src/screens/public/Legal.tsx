import { Link } from 'react-router';
import { usePageTitle } from './parts';
import './legal.css';

type Section = { title: string; body: string[] };

const TERMS: Section[] = [
  {
    title: 'About Clearmoot',
    body: [
      'Clearmoot is a tool for community organizers and small event organizers: it makes a sign-up page, takes payments, issues tickets and handles check-in, keeps the budget and expenses, and builds the event’s money report.',
      'Clearmoot does not run events. Every event on Clearmoot is created and run by its own organizers.',
    ],
  },
  {
    title: 'Organizer accounts',
    body: [
      'You are responsible for keeping your account and password safe, and for everything that happens in the community you manage. Keep your community and event details accurate.',
    ],
  },
  {
    title: 'What organizers are responsible for',
    body: [
      'Organizers are fully responsible for their events: the information shown, how the event runs, schedule changes, cancellations, and refunds to participants.',
      'The figures in the report come from what organizers record. Organizers are responsible for the accuracy of income, expenses, and receipts.',
    ],
  },
  {
    title: 'Participant payments',
    body: [
      'Automatic payments (QRIS, e-wallets, virtual accounts) are processed by Midtrans through the community’s own merchant account. Participants’ money never passes through a Clearmoot account. Clearmoot does not hold participants’ money and takes no fee per ticket. Payment gateway fees follow Midtrans’ own terms.',
      'With bank transfer, participants pay straight into the account the organizers list. Clearmoot only stores the uploaded proof so the organizers can check and confirm it.',
    ],
  },
  {
    title: 'Refunds',
    body: [
      'Each event’s organizers set their own refund policy. Because Clearmoot does not hold participants’ money, refund requests go straight to the organizers.',
    ],
  },
  {
    title: 'Subscriptions',
    body: [
      'Community and Pro are paid in advance, monthly or yearly, through Midtrans. If a plan ends and is not renewed, the community goes back to the Free limits. Detailed terms on renewals and subscription refunds will be added in the final version of this document.',
    ],
  },
  {
    title: 'What you may not use Clearmoot for',
    body: [
      'Clearmoot may not be used for fraud, misleading fundraising, unlawful events, or collecting other people’s data without a legitimate reason. We may switch off events or accounts that break these rules.',
    ],
  },
  {
    title: 'Changes and contact',
    body: [
      'These terms may change. We will announce important changes on this site. Send questions to hello@clearmoot.com.',
    ],
  },
];

const PRIVACY: Section[] = [
  {
    title: 'What we collect',
    body: [
      'From organizers: name, email, password (stored as a hash, never as plain text), community details, bank transfer details, and the Midtrans account keys if connected.',
      'From participants: name, WhatsApp number, email (optional), a note for the organizers (optional), a photo of the transfer proof when paying by bank transfer, the payment status from Midtrans, and the check-in time.',
      'From event records: the budget, expenses, other income, and receipt photos uploaded by organizers.',
    ],
  },
  {
    title: 'What we use it for',
    body: [
      'To issue tickets, record and confirm payments, check people in, and build the money report. We do not sell data and do not use it for advertising.',
    ],
  },
  {
    title: 'Who can see it',
    body: [
      'Participant details and transfer proofs are visible only to the organizers of that event.',
      'A public report is visible only after the organizers publish it. It shows income and expense figures, participant counts, and receipt photos, but never participants’ names or WhatsApp numbers.',
    ],
  },
  {
    title: 'Other parties involved',
    body: [
      'Midtrans processes online payments under its own privacy policy. The app and its files are stored on Cloudflare infrastructure.',
    ],
  },
  {
    title: 'Cookies and storage on your device',
    body: [
      'We use a session cookie so organizers stay signed in. Your light or dark mode choice is stored in your browser. We do not use advertising cookies.',
    ],
  },
  {
    title: 'Your rights',
    body: [
      'Under Indonesia’s Personal Data Protection Law (Law No. 27 of 2022), you can ask to access, correct, or delete your personal data. Participants can contact the event’s organizers or us at hello@clearmoot.com. Details on how long data is kept will be added in the final version of this document.',
    ],
  },
];

const PAGES = {
  terms: {
    title: 'Terms of Service',
    lede: 'The ground rules for using Clearmoot, for organizers and participants.',
    sections: TERMS,
  },
  privacy: {
    title: 'Privacy Policy',
    lede: 'What data we keep, what it is for, and who can see it.',
    sections: PRIVACY,
  },
} as const;

export function Legal({ page }: { page: 'terms' | 'privacy' }) {
  const doc = PAGES[page];
  usePageTitle(doc.title);

  return (
    <article className="wrap wrap--reading legal">
      <header className="legal__head">
        <span className="badge">Draft, under review</span>
        <h1 className="legal__title">{doc.title}</h1>
        <p className="legal__lede">{doc.lede}</p>
        <p className="small faint">
          This document is a draft and will be reviewed before the final version. See also the{' '}
          {page === 'terms' ? (
            <Link to="/privacy">Privacy Policy</Link>
          ) : (
            <Link to="/terms">Terms of Service</Link>
          )}
          .
        </p>
      </header>
      <ol className="legal__sections">
        {doc.sections.map((s) => (
          <li key={s.title}>
            <h2 className="section-title">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p.slice(0, 32)}>{p}</p>
            ))}
          </li>
        ))}
      </ol>
    </article>
  );
}
