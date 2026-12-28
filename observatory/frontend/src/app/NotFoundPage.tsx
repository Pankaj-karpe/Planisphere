import { Link } from 'react-router-dom';
import { EmptyState } from '@/design-system/patterns/EmptyState';

export default function NotFoundPage() {
  return (
    <EmptyState
      title="Nothing out here"
      description="That page doesn't exist."
      action={
        <Link to="/" className="text-accent underline underline-offset-4">
          Back to the home page
        </Link>
      }
    />
  );
}