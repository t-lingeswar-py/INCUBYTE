import { useEffect, useState, type FormEvent } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import { useAuth, type AuthUser } from './context/auth-context';
import { apiRequest } from './services/api';

interface EventSummary {
  id: string;
  title: string;
  description: string;
  venue: string;
  startAt: string;
  price: string;
  capacity: number;
  availableSeats: number;
}

interface Booking {
  id: string;
  quantity: number;
  unitPrice: string;
  total: string;
  status: 'CONFIRMED' | 'CANCELLED';
  createdAt: string;
  event: Pick<EventSummary, 'title' | 'venue' | 'startAt'>;
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function Navigation() {
  const { token, user, signOut } = useAuth();

  return (
    <header className="topbar">
      <Link aria-label="Gather home" className="brand" to="/">
        <span className="brand-mark">g.</span> gather
      </Link>
      <nav aria-label="Main navigation">
        <Link to="/#events">Discover</Link>
        {token ? (
          <>
            <Link to="/bookings">My bookings</Link>
            {user?.role === 'ADMIN' && <Link to="/admin">Dashboard</Link>}
            <button className="nav-link" onClick={signOut} type="button">
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Sign in</Link>
            <Link className="nav-cta" to="/register">
              Create account
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

function EventList() {
  const [response, setResponse] = useState<{
    query: string;
    events: EventSummary[];
    error: string;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [venue, setVenue] = useState('');
  const [sort, setSort] = useState<'date' | 'price'>('date');
  const query = new URLSearchParams({ sort });
  if (search.trim()) query.set('search', search.trim());
  if (venue.trim()) query.set('venue', venue.trim());
  const queryText = query.toString();

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ events: EventSummary[] }>(`/api/events?${queryText}`, {
      signal: controller.signal,
    })
      .then(({ events: upcoming }) =>
        setResponse({ query: queryText, events: upcoming, error: '' }),
      )
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === 'AbortError') return;
        setResponse({
          query: queryText,
          events: [],
          error:
            requestError instanceof Error
              ? requestError.message
              : 'Events aren’t available right now. Please try again soon.',
        });
      });

    return () => controller.abort();
  }, [queryText]);

  const activeResponse = response?.query === queryText ? response : null;
  const loading = activeResponse === null;
  const events = activeResponse?.events ?? [];
  const error = activeResponse?.error ?? '';

  return (
    <>
      <form className="event-filters" onSubmit={(event) => event.preventDefault()}>
        <label>
          Search events
          <input
            aria-label="Search events"
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Artist, event, or venue"
            value={search}
          />
        </label>
        <label>
          Location
          <input
            aria-label="Filter by venue"
            onChange={(event) => setVenue(event.currentTarget.value)}
            placeholder="Any venue"
            value={venue}
          />
        </label>
        <label>
          Sort by
          <select
            aria-label="Sort events"
            onChange={(event) => setSort(event.currentTarget.value as 'date' | 'price')}
            value={sort}
          >
            <option value="date">Soonest</option>
            <option value="price">Price</option>
          </select>
        </label>
      </form>
      {loading ? (
        <p className="event-state" role="status">
          Finding your next great night…
        </p>
      ) : error ? (
        <p className="event-state" role="alert">
          {error}
        </p>
      ) : events.length === 0 ? (
        <p className="event-state" role="status">
          No upcoming events yet. Check back soon.
        </p>
      ) : (
        <div className="event-grid">
          {events.map((event) => (
            <article className="event-card" key={event.id}>
              <Link className="event-card-link" to={`/events/${event.id}`}>
                <div className="event-art" aria-hidden="true">
                  ✳
                </div>
                <div className="event-card-content">
                  <p className="eyebrow">{formatDate(event.startAt)}</p>
                  <h3>{event.title}</h3>
                  <p className="muted">{event.venue}</p>
                  <p className="event-price">
                    ${event.price} <span>· {event.availableSeats} spots left</span>
                  </p>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function LandingPage() {
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Good things happen together</p>
          <h1>
            Live moments.
            <br />
            <span>Shared forever.</span>
          </h1>
          <p className="hero-description">
            Find your people, discover what’s happening, and get there before the good seats are
            gone.
          </p>
          <a className="button button-primary" href="#events">
            Explore events <span aria-hidden="true">↗</span>
          </a>
          <div className="social-proof">
            <span className="proof-dot" /> Your next story starts here
          </div>
        </div>
        <div className="hero-art" aria-label="Colorful abstract event poster">
          <div className="poster-orbit orbit-one" />
          <div className="poster-orbit orbit-two" />
          <div className="poster-center">
            BE
            <br />
            THERE
          </div>
          <div className="poster-label">
            ONE NIGHT
            <br />
            ONLY · 2026
          </div>
          <div className="poster-spark">✳</div>
        </div>
        <div className="hero-index">01 — FIND YOUR NEXT THING</div>
      </section>
      <section className="events-section" id="events">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Picked for you</p>
            <h2>Make a night of it.</h2>
          </div>
          <a className="text-link" href="#events">
            All events <span aria-hidden="true">→</span>
          </a>
        </div>
        <EventList />
      </section>
      <footer>
        <Link className="brand" to="/">
          <span className="brand-mark">g.</span> gather
        </Link>
        <span>Make memories, not plans.</span>
      </footer>
    </main>
  );
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      if (isRegister) {
        await apiRequest<{ user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setMessage('Your account is ready. Sign in to continue.');
      } else {
        const result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        signIn(result.token, result.user);
        navigate('/');
      }
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : 'Could not reach the server. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">{isRegister ? 'Join the crowd' : 'Good to see you again'}</p>
        <h1>{isRegister ? 'Make it memorable.' : 'Welcome back.'}</h1>
        <p className="muted">
          {isRegister
            ? 'Create an account to book your next experience.'
            : 'Sign in and get back to the good stuff.'}
        </p>
        <form onSubmit={submit}>
          {isRegister && (
            <label>
              Name
              <input autoComplete="name" name="name" required maxLength={100} />
            </label>
          )}
          <label>
            Email
            <input autoComplete="email" name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Password
            <input
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              maxLength={72}
              minLength={isRegister ? 8 : 1}
              name="password"
              type="password"
              required
            />
          </label>
          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
          <button className="button button-primary form-submit" disabled={busy} type="submit">
            {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? 'Already have an account?' : 'New around here?'}{' '}
          <Link to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create account'}
          </Link>
        </p>
      </div>
    </main>
  );
}

function EventDetailsPage() {
  const { id = '' } = useParams();
  const { token } = useAuth();
  const [response, setResponse] = useState<{
    id: string;
    event?: EventSummary;
    error?: string;
  } | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{ event: EventSummary }>(`/api/events/${id}`, { signal: controller.signal })
      .then(({ event: result }) => setResponse({ id, event: result }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setResponse({
          id,
          error: error instanceof Error ? error.message : 'Event details could not be loaded.',
        });
      });
    return () => controller.abort();
  }, [id]);

  const loading = response?.id !== id;
  const event = response?.id === id ? (response.event ?? null) : null;
  const loadError = response?.id === id ? response.error : '';

  async function book(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (!token || !event) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        token,
        body: JSON.stringify({ eventId: event.id, quantity }),
      });
      setMessage(`Booked ${result.booking.quantity} ticket(s). Total: $${result.booking.total}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Booking could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <main className="page-container">
        <p role="status">Loading event…</p>
      </main>
    );
  if (!event)
    return (
      <main className="page-container">
        <p role="alert">{loadError || message || 'Event not found.'}</p>
      </main>
    );

  return (
    <main className="page-container">
      <Link className="text-link back-link" to="/">
        ← Back to events
      </Link>
      <article className="detail-card">
        <div className="event-art detail-art" aria-hidden="true">
          ✳
        </div>
        <div className="detail-content">
          <p className="eyebrow">
            {formatDate(event.startAt)} · {event.venue}
          </p>
          <h1>{event.title}</h1>
          <p className="detail-description">{event.description}</p>
          <p className="event-price">
            ${event.price} <span>per ticket · {event.availableSeats} available</span>
          </p>
          {token ? (
            <form className="booking-form" onSubmit={book}>
              <label>
                Tickets
                <input
                  aria-label="Ticket quantity"
                  max={event.availableSeats}
                  min={1}
                  onChange={(change) => setQuantity(Number(change.currentTarget.value))}
                  type="number"
                  value={quantity}
                />
              </label>
              <button
                className="button button-primary"
                disabled={busy || event.availableSeats < 1}
                type="submit"
              >
                {busy ? 'Booking…' : event.availableSeats < 1 ? 'Sold out' : 'Book tickets'}
              </button>
            </form>
          ) : (
            <Link className="button button-primary" to="/login">
              Sign in to book
            </Link>
          )}
          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
        </div>
      </article>
    </main>
  );
}

function BookingHistoryPage() {
  const { token } = useAuth();
  const [history, setHistory] = useState<{
    token: string;
    bookings: Booking[];
    error: string;
  } | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    apiRequest<{ bookings: Booking[] }>('/api/bookings', { token, signal: controller.signal })
      .then(({ bookings: records }) => setHistory({ token, bookings: records, error: '' }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setHistory({
          token,
          bookings: [],
          error: error instanceof Error ? error.message : 'Bookings could not be loaded.',
        });
      });
    return () => controller.abort();
  }, [token]);

  const loading = Boolean(token && history?.token !== token);
  const bookings = history?.token === token ? history.bookings : [];
  const loadError = history?.token === token ? history.error : '';

  async function cancel(bookingId: string) {
    if (!token) return;
    setMessage('');
    try {
      const result = await apiRequest<{ booking: Booking }>(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
        token,
      });
      setHistory((current) =>
        current && current.token === token
          ? {
              ...current,
              bookings: current.bookings.map((booking) =>
                booking.id === bookingId ? result.booking : booking,
              ),
            }
          : current,
      );
      setMessage('Your booking was cancelled.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Cancellation could not be completed.');
    }
  }

  if (!token) {
    return (
      <main className="page-container">
        <h1>Your bookings</h1>
        <p>Sign in to see your tickets.</p>
        <Link className="button button-primary" to="/login">
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="page-container">
      <p className="eyebrow">Your plans</p>
      <h1>Your bookings</h1>
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
      {loadError && <p role="alert">{loadError}</p>}
      {loading ? (
        <p role="status">Loading your bookings…</p>
      ) : bookings.length === 0 ? (
        <p className="event-state">
          No bookings yet. <Link to="/">Find an event</Link>.
        </p>
      ) : (
        <div className="booking-list">
          {bookings.map((booking) => (
            <article className="booking-card" key={booking.id}>
              <div>
                <p className="eyebrow">
                  {formatDate(booking.event.startAt)} · {booking.event.venue}
                </p>
                <h2>{booking.event.title}</h2>
                <p className="muted">
                  {booking.quantity} ticket(s) · ${booking.unitPrice} each · Total ${booking.total}
                </p>
                <span className={`booking-status status-${booking.status.toLowerCase()}`}>
                  {booking.status}
                </span>
              </div>
              {booking.status === 'CONFIRMED' && new Date(booking.event.startAt) > new Date() && (
                <button
                  className="button button-secondary"
                  onClick={() => void cancel(booking.id)}
                  type="button"
                >
                  Cancel booking
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

function localDateTime(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function AdminDashboardPage() {
  const { token, user } = useAuth();
  const [eventResponse, setEventResponse] = useState<{
    token: string;
    events: EventSummary[];
    error: string;
  } | null>(null);
  const [message, setMessage] = useState('');

  async function reloadEvents() {
    const result = await apiRequest<{ events: EventSummary[] }>('/api/events?sort=date', { token });
    if (token) setEventResponse({ token, events: result.events, error: '' });
  }

  useEffect(() => {
    if (!token || user?.role !== 'ADMIN') return;
    const controller = new AbortController();
    apiRequest<{ events: EventSummary[] }>('/api/events?sort=date', {
      token,
      signal: controller.signal,
    })
      .then(({ events: records }) => setEventResponse({ token, events: records, error: '' }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setEventResponse({
          token,
          events: [],
          error: error instanceof Error ? error.message : 'Events could not be loaded.',
        });
      });
    return () => controller.abort();
  }, [token, user?.role]);

  const loading = Boolean(token && eventResponse?.token !== token);
  const events = eventResponse?.token === token ? eventResponse.events : [];
  const loadError = eventResponse?.token === token ? eventResponse.error : '';

  if (!token || user?.role !== 'ADMIN') {
    return (
      <main className="page-container">
        <h1>Admin dashboard</h1>
        <p role="alert">Administrator access is required.</p>
      </main>
    );
  }

  async function submitCreate(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    setMessage('');
    try {
      await apiRequest('/api/events', {
        method: 'POST',
        token,
        body: JSON.stringify({
          ...values,
          startAt: new Date(String(values.startAt)).toISOString(),
          capacity: Number(values.capacity),
        }),
      });
      form.reset();
      await reloadEvents();
      setMessage('Event created.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Event could not be created.');
    }
  }

  async function update(event: EventSummary, formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const values = Object.fromEntries(new FormData(formEvent.currentTarget).entries());
    setMessage('');
    try {
      await apiRequest(`/api/events/${event.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          ...values,
          startAt: new Date(String(values.startAt)).toISOString(),
          capacity: Number(values.capacity),
        }),
      });
      await reloadEvents();
      setMessage(`${event.title} updated.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Event could not be updated.');
    }
  }

  async function addSeats(eventId: string, formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const count = Number(new FormData(form).get('count'));
    setMessage('');
    try {
      await apiRequest(`/api/events/${eventId}/seats`, {
        method: 'POST',
        token,
        body: JSON.stringify({ count }),
      });
      form.reset();
      await reloadEvents();
      setMessage('Seats added.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Seats could not be added.');
    }
  }

  async function removeEvent(eventId: string) {
    setMessage('');
    try {
      await apiRequest(`/api/events/${eventId}`, { method: 'DELETE', token });
      setEventResponse((current) =>
        current
          ? { ...current, events: current.events.filter((event) => event.id !== eventId) }
          : current,
      );
      setMessage('Event deleted.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Event could not be deleted.');
    }
  }

  return (
    <main className="page-container admin-page">
      <p className="eyebrow">Manage the calendar</p>
      <h1>Admin dashboard</h1>
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
      {loadError && <p role="alert">{loadError}</p>}
      {loadError && <p role="alert">{loadError}</p>}
      <section className="admin-create">
        <h2>Add an event</h2>
        <form className="admin-form" onSubmit={submitCreate}>
          <label>
            Event name
            <input name="title" required maxLength={200} />
          </label>
          <label>
            Venue
            <input name="venue" required maxLength={200} />
          </label>
          <label>
            Description
            <textarea name="description" required maxLength={10000} />
          </label>
          <label>
            Starts at
            <input name="startAt" type="datetime-local" required />
          </label>
          <label>
            Ticket price
            <input name="price" type="number" min="0.01" step="0.01" required />
          </label>
          <label>
            Capacity
            <input name="capacity" type="number" min="1" step="1" required />
          </label>
          <button className="button button-primary" type="submit">
            Create event
          </button>
        </form>
      </section>
      <section className="admin-events">
        <h2>Upcoming events</h2>
        {loading ? (
          <p role="status">Loading events…</p>
        ) : events.length === 0 ? (
          <p className="event-state">No upcoming events.</p>
        ) : (
          events.map((event) => (
            <article className="admin-event" key={event.id}>
              <h3>{event.title}</h3>
              <p className="muted">
                {event.availableSeats} of {event.capacity} seats available
              </p>
              <form className="admin-form" onSubmit={(formEvent) => void update(event, formEvent)}>
                <label>
                  Title
                  <input defaultValue={event.title} name="title" required />
                </label>
                <label>
                  Venue
                  <input defaultValue={event.venue} name="venue" required />
                </label>
                <label>
                  Description
                  <textarea defaultValue={event.description} name="description" required />
                </label>
                <label>
                  Starts at
                  <input
                    defaultValue={localDateTime(event.startAt)}
                    name="startAt"
                    type="datetime-local"
                    required
                  />
                </label>
                <label>
                  Price
                  <input
                    defaultValue={event.price}
                    name="price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </label>
                <label>
                  Capacity
                  <input
                    defaultValue={event.capacity}
                    name="capacity"
                    type="number"
                    min="1"
                    step="1"
                    required
                  />
                </label>
                <button className="button button-secondary" type="submit">
                  Save changes
                </button>
              </form>
              <form
                className="seat-form"
                onSubmit={(formEvent) => void addSeats(event.id, formEvent)}
              >
                <label>
                  Add seats
                  <input
                    aria-label={`Seats to add to ${event.title}`}
                    min="1"
                    name="count"
                    type="number"
                    required
                  />
                </label>
                <button className="button button-secondary" type="submit">
                  Add seats
                </button>
              </form>
              <button
                className="button button-danger"
                onClick={() => void removeEvent(event.id)}
                type="button"
              >
                Delete event
              </button>
            </article>
          ))
        )}
      </section>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-shell">
          <Navigation />
          <Routes>
            <Route element={<LandingPage />} path="/" />
            <Route element={<AuthPage mode="login" />} path="/login" />
            <Route element={<AuthPage mode="register" />} path="/register" />
            <Route element={<EventDetailsPage />} path="/events/:id" />
            <Route element={<BookingHistoryPage />} path="/bookings" />
            <Route element={<AdminDashboardPage />} path="/admin" />
          </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
