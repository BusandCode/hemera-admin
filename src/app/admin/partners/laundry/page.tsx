import { redirect } from 'next/navigation';

// Old URL. Laundry partners are now "E-Wash".
export default function LaundryRedirect() {
  redirect('/admin/partners/ewash');
}
