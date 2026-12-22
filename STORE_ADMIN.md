# EOMC store administration

Open /admin with a Supabase email and password. The admin role is granted by the project owner. Apply the storefront migration to an active Supabase project, then use that project's URL and publishable or anon key in Vercel's preview environment for the wix-replica branch. Run a fresh deployment if these values change.

Create or invite the owner through Supabase Auth. After the email is verified, grant access in the SQL editor with the owner's actual email:

```sql
insert into public.eomc_admins (user_id)
select id from auth.users
where lower(email) = lower('owner@example.com') and email_confirmed_at is not null
on conflict do nothing;
```

The migration seeds the original catalog. Pages controls storefront content, homepage media and headings, collection membership, and additional menu pages. Products supports creating, editing and hiding listings. Upload a GLB for 3D or upload sequential, evenly spaced photos for a 360° spin.

Orders & payments supports manual purchases, status changes, payment references, tracking, and printing a 4 × 6 address label. Fill in the return address under Pages. Print the purchased carrier label from a saved HTTPS carrier URL when using prepaid postage.

The checkout page retains the original store purchase links by default. Enable unpaid order requests from Pages → Checkout when the store is ready to accept them. The database prices new requests from its catalog. No card details are collected. Stripe can be added with server-side Checkout creation and signed webhooks that reconcile `stripe_session_id` and payment status in `eomc_orders`. Keep Stripe secrets server-side.

The Supabase project linked to the current deployment was inactive when this code was deployed. Restore was rejected by the account's two-active-free-project limit. The migration and owner role must be applied once a database is available.
