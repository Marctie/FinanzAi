import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { RecurringPage } from './recurring.page';
import { SharedModule } from '../../components/shared.module';

@NgModule({
  declarations: [RecurringPage],
  imports: [
    CommonModule,
    IonicModule,
    RouterModule.forChild([{ path: '', component: RecurringPage }]),
    SharedModule,
  ],
})
export class RecurringPageModule {}
