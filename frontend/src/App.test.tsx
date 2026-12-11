import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

const savedUser = {
  id: 'user-1',
  name: 'John',
  email: 'john@example.com',
  role: 'USER' as const,
};

function saveSession(role: 'USER' | 'ADMIN' = 'USER') {
  sessionStorage.setItem(
    'gather.session',
    JSON.stringify({
      token: 'signed-token',
      user: { ...savedUser, role },
    }),
  );
}

describe('App', () => {
  it('renders the event-booking landing page and authentication navigation', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /live moments/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /create account/i })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('submits registration to the backend and shows a success message', async () => {
    window.history.replaceState(null, '', '/register');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user: { id: 'user-1' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await user.type(screen.getByLabelText('Name'), 'John');
    await user.type(screen.getByLabelText('Email'), 'john@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'John',
        email: 'john@example.com',
        password: 'Password123',
      }),
    });
    expect(
      await screen.findByText('Your account is ready. Sign in to continue.'),
    ).toBeInTheDocument();
  });

  it('stores the returned login token and shows authenticated navigation', async () => {
    window.history.replaceState(null, '', '/login');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        token: 'signed-token',
        user: { ...savedUser, role: 'ADMIN' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await user.type(screen.getByLabelText('Email'), 'john@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute('href', '/bookings');
    expect(sessionStorage.getItem('gather.session')).toContain('signed-token');
  });

  it('links each upcoming event to its detail page', async () => {
    window.history.replaceState(null, '', '/');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          events: [
            {
              id: 'event-1',
              title: 'Winter Concert',
              venue: 'Main Hall',
              startAt: '2027-01-01T20:00:00.000Z',
              price: '12.35',
              availableSeats: 10,
            },
          ],
        }),
      }),
    );

    render(<App />);
    expect(await screen.findByRole('link', { name: /winter concert/i })).toHaveAttribute(
      'href',
      '/events/event-1',
    );
  });

  it('submits a booking from the event detail page with the saved token', async () => {
    window.history.replaceState(null, '', '/events/event-1');
    saveSession();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          event: {
            id: 'event-1',
            title: 'Winter Concert',
            description: 'Live music',
            venue: 'Main Hall',
            startAt: '2027-01-01T20:00:00.000Z',
            price: '12.35',
            capacity: 10,
            availableSeats: 10,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          booking: { quantity: 2, total: '24.70' },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await user.clear(await screen.findByLabelText('Ticket quantity'));
    await user.type(screen.getByLabelText('Ticket quantity'), '2');
    await user.click(screen.getByRole('button', { name: 'Book tickets' }));

    expect(await screen.findByText('Booked 2 ticket(s). Total: $24.70.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/bookings',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer signed-token' }),
        body: JSON.stringify({ eventId: 'event-1', quantity: 2 }),
      }),
    );
  });

  it('loads booking history and marks a booking cancelled after the API confirms it', async () => {
    window.history.replaceState(null, '', '/bookings');
    saveSession();
    const booking = {
      id: 'booking-1',
      quantity: 2,
      unitPrice: '12.35',
      total: '24.70',
      status: 'CONFIRMED',
      event: {
        title: 'Winter Concert',
        venue: 'Main Hall',
        startAt: '2027-01-01T20:00:00.000Z',
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ bookings: [booking] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ booking: { ...booking, status: 'CANCELLED' } }),
      });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Winter Concert' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByText('Your booking was cancelled.')).toBeInTheDocument();
    expect(screen.getByText('CANCELLED')).toBeInTheDocument();
  });

  it('lets an administrator create an event through the event API', async () => {
    window.history.replaceState(null, '', '/admin');
    saveSession('ADMIN');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ events: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: 'event-2' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ events: [] }) });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await user.type(await screen.findByLabelText('Event name'), 'Winter Concert');
    await user.type(screen.getByLabelText('Venue'), 'Main Hall');
    await user.type(screen.getByLabelText('Description'), 'Live music');
    await user.type(screen.getByLabelText('Starts at'), '2027-01-01T20:00');
    await user.type(screen.getByLabelText('Ticket price'), '12.35');
    await user.type(screen.getByLabelText('Capacity'), '10');
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Event created.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer signed-token' }),
        body: expect.stringContaining('"title":"Winter Concert"'),
      }),
    );
  });
});
