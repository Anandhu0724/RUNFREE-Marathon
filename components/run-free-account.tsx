'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Camera, Eye, EyeOff, LoaderCircle, LockKeyhole, X } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { CONFIG } from '@/lib/run-free-config'
import RunFreePhotoStudio from '@/components/run-free-photo-studio'

const supabase = createClient()
type AuthView = 'login' | 'forgot' | 'recovery'

function getStrength(password: string) {
  if (password.length < 8) return 0
  let score = 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score++
  return score
}

function authMessage(issue: unknown) {
  const message = issue instanceof Error ? issue.message.toLowerCase() : ''
  if (message.includes('invalid login') || message.includes('invalid credentials')) return 'Email or password is incorrect.'
  if (message.includes('not confirmed') || message.includes('email_not_confirmed')) return 'Please confirm your email before logging in.'
  if (message.includes('already registered') || message.includes('already been registered')) return 'An account already exists for this email. Log in instead.'
  if (message.includes('rate limit') || message.includes('too many')) return 'Too many requests. Please wait a few minutes and try again.'
  if (message.includes('fetch') || message.includes('network')) return 'A network error interrupted the request. Check your connection and try again.'
  if (message.includes('password')) return 'Use a password with at least 8 characters.'
  return 'We could not complete that request. Please try again.'
}

export default function RunFreeAccount({ user }: { user: User | null }) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const [view, setView] = useState<AuthView | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingEmail, setPendingEmail] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [strengthPassword, setStrengthPassword] = useState('')
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [cooldownNow, setCooldownNow] = useState(Date.now())
  const [studioOpen, setStudioOpen] = useState(false)
  const [registrationAllowed, setRegistrationAllowed] = useState(!CONFIG.REQUIRE_REGISTRATION_FOR_FRAME)
  const [registrationChecked, setRegistrationChecked] = useState(!CONFIG.REQUIRE_REGISTRATION_FOR_FRAME)

  useEffect(() => {
    const openLogin = () => openView('login')
    const recoverPassword = () => openView('recovery')
    window.addEventListener('run-free:open-auth', openLogin)
    window.addEventListener('run-free:password-recovery', recoverPassword)
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const query = new URLSearchParams(window.location.search)
    if (hash.has('error') || query.has('error')) {
      setError('This recovery link has expired or has already been used. Request a fresh reset link.')
      setView('forgot')
    }
    return () => {
      window.removeEventListener('run-free:open-auth', openLogin)
      window.removeEventListener('run-free:password-recovery', recoverPassword)
    }
  }, [])

  useEffect(() => {
    if (user && view && view !== 'recovery') setView(null)
  }, [user, view])

  useEffect(() => {
    if (!user) setStudioOpen(false)
  }, [user])

  useEffect(() => {
    if (!cooldownUntil) return
    const interval = window.setInterval(() => setCooldownNow(Date.now()), 250)
    return () => window.clearInterval(interval)
  }, [cooldownUntil])

  useEffect(() => {
    if (!CONFIG.REQUIRE_REGISTRATION_FOR_FRAME || !user) {
      setRegistrationAllowed(!CONFIG.REQUIRE_REGISTRATION_FOR_FRAME)
      setRegistrationChecked(!CONFIG.REQUIRE_REGISTRATION_FOR_FRAME)
      return
    }
    let active = true
    setRegistrationChecked(false)
    supabase.rpc('is_registered').then(({ data, error: issue }: { data: boolean | null; error: unknown }) => {
      if (!active) return
      setRegistrationAllowed(!issue && data === true)
      setRegistrationChecked(true)
    })
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!view) return
    returnFocusRef.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => emailRef.current?.focus(), 0)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && view !== 'recovery') { event.preventDefault(); closeView() }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]'))
      if (!focusable.length) return
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus() }
      else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      returnFocusRef.current?.focus()
    }
  }, [view])

  function openView(next: AuthView) {
    setError('')
    setMessage('')
    setShowPassword(false)
    setStrengthPassword('')
    setView(next)
  }

  function closeView() {
    if (view === 'recovery') return
    setView(null)
    setError('')
    setMessage('')
  }

  function go(next: AuthView) {
    setError('')
    setMessage('')
    setShowPassword(false)
    setStrengthPassword('')
    setView(next)
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')
    setError(''); setMessage(''); setBusy(true)
    try {
      const { error: issue } = await supabase.auth.signInWithPassword({ email, password })
      if (issue) throw issue
      setView(null)
    } catch (issue) {
      const copy = authMessage(issue)
      setError(copy)
      if (copy === 'Please confirm your email before logging in.') setPendingEmail(email)
    } finally { setBusy(false) }
  }

  async function submitForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim().toLowerCase()
    setError(''); setMessage(''); setBusy(true)
    try {
      const { error: issue } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: CONFIG.SITE_URL })
      if (issue) throw issue
      setPendingEmail(email)
      setCooldownUntil(Date.now() + 30000)
      setMessage('If an account exists for that email, we have sent a reset link. Check your inbox and spam folder.')
    } catch (issue) { setError(authMessage(issue)) }
    finally { setBusy(false) }
  }

  async function submitRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const confirm = String(form.get('confirm') ?? '')
    if (password.length < 8) return setError('Use a password with at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    setError(''); setMessage(''); setBusy(true)
    try {
      const { error: issue } = await supabase.auth.updateUser({ password })
      if (issue) throw issue
      setMessage('Password updated. You are logged in.')
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
      window.setTimeout(() => setView(null), 1200)
    } catch (issue) { setError(authMessage(issue)) }
    finally { setBusy(false) }
  }

  async function resendConfirmation() {
    if (!pendingEmail || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const { error: issue } = await supabase.auth.resend({ type: 'signup', email: pendingEmail, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } })
      if (issue) throw issue
      setMessage('A confirmation email has been sent. Check your inbox and spam folder.')
    } catch (issue) { setError(authMessage(issue)) }
    finally { setBusy(false) }
  }

  function passwordFields(confirmField = false) {
    return <>
      <label className="account-field">Password <span className="password-input-wrap"><input name="password" type={showPassword ? 'text' : 'password'} autoComplete={view === 'login' ? 'current-password' : 'new-password'} minLength={view === 'login' ? undefined : 8} onChange={(event) => setStrengthPassword(event.target.value)} required /><button type="button" className="password-visibility" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff /> : <Eye />}</button></span></label>
      {confirmField && <label className="account-field">Confirm password<input name="confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} required /></label>}
    </>
  }

  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - cooldownNow) / 1000))
  const strength = getStrength(strengthPassword)

  return <>
    {user && registrationAllowed && <button className="create-photo-button" type="button" onClick={() => setStudioOpen(true)}><Camera aria-hidden="true" /><span>CREATE YOUR RUN FREE PHOTO</span><ArrowRight aria-hidden="true" /></button>}
    {user && registrationChecked && CONFIG.REQUIRE_REGISTRATION_FOR_FRAME && !registrationAllowed && <p className="photo-registration-required">Register first to create your photo. <a href="#register">Register for the run</a></p>}
    {user && studioOpen && <RunFreePhotoStudio initialName={String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? '')} onClose={() => setStudioOpen(false)} />}
    {view && <div className="account-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && view !== 'recovery') closeView() }}>
      <section ref={dialogRef} className="account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-title">
        {view !== 'recovery' && <button type="button" className="account-close" aria-label="Close dialog" onClick={closeView}><X /></button>}
        <p className="account-kicker"><LockKeyhole /> RUN FREE ACCOUNT</p>
        <div className="account-view" key={view}>
          {view === 'login' && <><h2 id="account-title">Welcome back.</h2><p className="account-intro">Log in to create your RUN FREE photo.</p><form onSubmit={submitLogin} className="account-form"><label className="account-field">Email<input ref={emailRef} name="email" type="email" autoComplete="email" required /></label>{passwordFields()}<button type="button" className="account-link account-forgot" onClick={() => go('forgot')}>Forgot password?</button>{error && <p className="account-error" role="alert">{error}</p>}{message && <p className="account-message" role="status">{message}</p>}{pendingEmail && error.includes('confirm') && <button type="button" className="account-link" disabled={busy} onClick={() => void resendConfirmation()}>Resend confirmation to {pendingEmail}</button>}<button className="account-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle className="account-spinner" /> : null}{busy ? 'Logging in…' : 'Log in'}</button></form><p className="account-switch">New here? <a href="#register">Register to participate</a></p></>}
          {view === 'forgot' && <>
            <h2 id="account-title">Reset password.</h2>
            <p className="account-intro">We’ll send a reset link if an account matches that email.</p>
            <form onSubmit={submitForgot} className="account-form">
              <label className="account-field">Email<input ref={emailRef} name="email" type="email" autoComplete="email" required /></label>
              {error && <p className="account-error" role="alert">{error}</p>}
              {message && <p className="account-message" role="status">{message}</p>}
              <button className="account-submit" type="submit" disabled={busy || cooldownSeconds > 0}>{busy ? <LoaderCircle className="account-spinner" /> : null}{busy ? 'Sending…' : cooldownSeconds ? `Resend in ${cooldownSeconds}s` : 'Send reset link'}</button>
            </form>
            <p className="account-switch"><button type="button" onClick={() => go('login')}>Back to log in</button></p>
          </>}
          {view === 'recovery' && <>
            <h2 id="account-title">Set a new password.</h2>
            <p className="account-intro">Choose a new password for your RUN FREE account.</p>
            <form onSubmit={submitRecovery} className="account-form">
              {passwordFields(true)}
              <div className={`password-strength strength-${strength}`}><span><i /></span><b>{strength < 2 ? 'Weak' : strength === 2 ? 'Okay' : 'Strong'}</b></div>
              {error && <p className="account-error" role="alert">{error}</p>}
              {message && <p className="account-message" role="status">{message}</p>}
              <button className="account-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle className="account-spinner" /> : null}{busy ? 'Updating…' : 'Update password'}</button>
            </form>
            {error && <button type="button" className="account-link" onClick={() => go('forgot')}>Request a fresh reset link</button>}
          </>}
        </div>
      </section>
    </div>}
  </>
}
