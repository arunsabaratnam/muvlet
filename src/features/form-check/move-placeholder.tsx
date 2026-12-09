import { Redirect } from 'expo-router';

import { PlaceholderScreen } from '@/components/placeholder-screen';

import { useRouteMove } from './route-move';

/** Stands in for a move's page until it is built; an unknown move goes back to the library. */
export default function MovePlaceholder() {
  const move = useRouteMove();
  if (!move) return <Redirect href="/form-check" />;
  return <PlaceholderScreen title={move.name} />;
}
