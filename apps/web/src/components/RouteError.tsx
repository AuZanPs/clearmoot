import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { buttonClass } from './ui';

export function RouteError() {
  const err = useRouteError();
  const missing = isRouteErrorResponse(err) && err.status === 404;
  return (
    <div className="wrap wrap--reading" style={{ paddingBlock: 96 }}>
      <p className="eyebrow">{missing ? '404' : 'Something went wrong'}</p>
      <h1 className="page-title" style={{ marginTop: 8 }}>
        {missing ? 'This page does not exist.' : 'This page failed to load.'}
      </h1>
      <p className="lede" style={{ marginTop: 12 }}>
        {missing
          ? 'The link may have a typo, or the event was removed.'
          : 'Try reloading. If it still fails, let us know.'}
      </p>
      <div className="row" style={{ marginTop: 24 }}>
        <Link to="/" className={buttonClass('primary')}>
          Go home
        </Link>
        <button
          type="button"
          className={buttonClass('secondary')}
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    </div>
  );
}
