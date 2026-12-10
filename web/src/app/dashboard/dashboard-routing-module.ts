import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Home } from './home/home';
import { TourPackagesComponent } from './tour-packages/tour-packages';
import { CountriesComponent } from './countries/countries';
import { CitiesComponent } from './cities/cities';
import { DestinationsComponent } from './destinations/destinations';
import { DashboardReviewsComponent } from './reviews/reviews';
import { DashboardContactMessagesComponent } from './contact-messages/contact-messages';
import { DashboardMaintenanceComponent } from './maintenance/maintenance';
import { DashboardSupportSettingsComponent } from './support-settings/support-settings';
import { DashboardTicketsComponent } from './tickets/tickets';
import { DashboardProfileComponent } from './profile/profile';

const routes: Routes = [
  { path: '', component: Home, title: 'Dashboard - Yettoexplore' },
  { path: 'tours', component: TourPackagesComponent, title: 'Tour Packages - Yettoexplore' },
  { path: 'countries', component: CountriesComponent, title: 'Countries - Yettoexplore' },
  { path: 'cities', component: CitiesComponent, title: 'Cities - Yettoexplore' },
  { path: 'destinations', component: DestinationsComponent, title: 'Destinations - Yettoexplore' },
  { path: 'reviews', component: DashboardReviewsComponent, title: 'Customer Reviews - Yettoexplore' },
  { path: 'messages', component: DashboardContactMessagesComponent, title: 'Contact Messages - Yettoexplore' },
  { path: 'tickets', component: DashboardTicketsComponent, title: 'Support Tickets - Yettoexplore' },
  { path: 'support-settings', component: DashboardSupportSettingsComponent, title: 'Support & Legal CMS - Yettoexplore' },
  { path: 'maintenance', component: DashboardMaintenanceComponent, title: 'System Maintenance - Yettoexplore' },
  { path: 'profile', component: DashboardProfileComponent, title: 'Profile & Account Settings - Yettoexplore' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DashboardRoutingModule { }
