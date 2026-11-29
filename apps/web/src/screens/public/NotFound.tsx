import { Link } from 'react-router';
import { buttonClass } from '../../components/ui';
import { PageState, usePageTitle } from './parts';

export function NotFound() {
  usePageTitle('Page not found');
  return (
    <PageState
      eyebrow="404"
      title="This page does not exist."
      action={
        <>
          <Link to="/" className={buttonClass('primary', 'md', 'button--pill')}>
            Go to the homepage
          </Link>
          <Link to="/pricing" className={buttonClass('ghost', 'md', 'button--pill')}>
            See pricing
          </Link>
        </>
      }
    >
      The link may have a typo, or the page has moved. If you are looking for an event, ask the
      organizers for the link again.
    </PageState>
  );
}
