import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="narrow">
      <h1>Page not found</h1>
      <p>That address does not match a page here.</p>
      <p>
        <Link to="/" className="button button-primary">
          Find a clinician who fits
        </Link>
      </p>
    </div>
  );
}
