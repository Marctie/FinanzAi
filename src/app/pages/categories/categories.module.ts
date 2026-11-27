import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { CategoriesPage } from './categories.page';
import { SharedModule } from '../../components/shared.module';

@NgModule({
  declarations: [CategoriesPage],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    IonicModule,
    RouterModule.forChild([{ path: '', component: CategoriesPage }]),
    SharedModule,
  ],
})
export class CategoriesPageModule {}
