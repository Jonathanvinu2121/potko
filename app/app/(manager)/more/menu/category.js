import { Redirect, useLocalSearchParams } from 'expo-router';
import { useDesk } from '../../../../src/lib/desk';
import { DeskCategoryForm } from '../../../../src/screens/desk/Category';

// Add or edit a category on a page of its own, on a desktop. On a phone it is a sheet over the menu.
//   ?id=  the category; none: a new one
export default function CategoryFormPage() {
  const id = Number(useLocalSearchParams().id) || null;
  return useDesk() ? <DeskCategoryForm key={id ?? 'new'} id={id} /> : <Redirect href="/more/menu" />;
}
