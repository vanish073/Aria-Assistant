import { Toaster as Sonner } from 'sonner';

export const Toaster = () => (
  <Sonner
    position="bottom-center"
    visibleToasts={1}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast: 'flex w-fit max-w-[calc(100vw-2rem)] mx-auto inset-x-0 items-center gap-4 rounded-md bg-inverse px-4 py-2.5 font-sans text-base text-on-inverse shadow-lg',
        icon: 'hidden',
        actionButton: 'shrink-0 rounded-xs font-medium underline underline-offset-4 hover:no-underline focus-visible:outline-on-inverse',
      },
    }}
  />
);
