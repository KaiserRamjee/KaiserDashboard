import { Link } from 'react-router'

export function NotFound() {
  return <p className="text-muted">Nothing here. <Link to="/" className="text-accent-text underline">Go home</Link></p>
}
