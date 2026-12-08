// The web page Google Play links to for deleting an account without the app (spec D13). It signs
// the person in, then calls the same delete-account function the app does.
// supabase-js comes from ./vendor, copied from the app's own node_modules (same version).
const { createClient } = window.supabase;

const { url, publishableKey } = window.MUVLET;
// Apple and Google come back to this page with a one-time code, which supabase-js swaps for a session.
const supabase = createClient(url, publishableKey, { auth: { flowType: 'pkce', detectSessionInUrl: true } });

const $ = (id) => document.getElementById(id);
const message = $('message');

function say(text, isError = false) {
  message.textContent = text;
  message.className = isError ? 'error' : '';
}

function errorText(error) {
  if (error?.code === 'invalid_credentials') return "That email and password don't match.";
  if (error?.name === 'AuthRetryableFetchError' || error?.name === 'FunctionsFetchError') {
    return "You're offline. Connect and try again.";
  }
  return 'Something went wrong. Try again.';
}

function show(state, email = '') {
  $('sign-in').hidden = state !== 'signed-out';
  $('signed-in').hidden = state !== 'signed-in';
  $('done').hidden = state !== 'done';
  $('confirm').hidden = true;
  $('ask').hidden = false;
  $('who').textContent = email;
}

async function refresh() {
  const { data } = await supabase.auth.getSession();
  show(data.session ? 'signed-in' : 'signed-out', data.session?.user.email ?? '');
}

for (const button of document.querySelectorAll('[data-provider]')) {
  button.addEventListener('click', async () => {
    say('');
    const redirectTo = location.origin + location.pathname;
    const { error } = await supabase.auth.signInWithOAuth({ provider: button.dataset.provider, options: { redirectTo } });
    if (error) say(errorText(error), true);
  });
}

$('email-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  say('');
  const submit = event.submitter;
  submit.disabled = true;
  const { error } = await supabase.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
  submit.disabled = false;
  if (error) return say(errorText(error), true);
  await refresh();
});

$('ask').addEventListener('click', () => {
  $('ask').hidden = true;
  $('confirm').hidden = false;
});

$('cancel').addEventListener('click', () => {
  $('confirm').hidden = true;
  $('ask').hidden = false;
});

$('delete').addEventListener('click', async () => {
  say('');
  $('delete').disabled = true;
  const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  $('delete').disabled = false;
  if (error || data?.deleted !== true) return say(errorText(error), true);
  await supabase.auth.signOut({ scope: 'local' });
  show('done');
});

refresh();
