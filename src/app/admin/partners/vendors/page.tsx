import { redirect } from 'next/navigation';

// Old URL. Food partners are now "E-Chop".
export default function VendorsRedirect() {
  redirect('/admin/partners/echop');
}
