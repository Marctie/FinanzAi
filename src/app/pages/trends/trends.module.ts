import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { TrendsPage } from './trends.page';
import { SharedModule } from '../../components/shared.module';

@NgModule({
  declarations: [TrendsPage],
  imports: [
    CommonModule,
    IonicModule,
    RouterModule.forChild([{ path: '', component: TrendsPage }]),
    SharedModule,
  ],
})
export class TrendsPageModule {}
