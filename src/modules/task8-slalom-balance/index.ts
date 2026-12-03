
import { lazy } from 'react';
import { defineModule } from '@/core/types/module';

export default defineModule({
  id: 'task8-slalom-balance',

  title: 'Toony Penguin Ice Slide',

  summary:
    'An interactive balance rehabilitation game that uses real-time pose tracking to control a sliding penguin through lateral weight shifting.',

  categoryId: 'weight-shifting-and-balance',

  activityId: 'lateral-weight-shifting',

  status: 'demo',

  requiresCamera: true,

  tracking: ['pose'],

  component: lazy(() => import('./SlalomBalanceModule')),
});
