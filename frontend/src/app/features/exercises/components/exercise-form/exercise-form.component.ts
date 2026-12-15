import { Component, DestroyRef, OnInit, inject, signal, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule, Validators } from '@angular/forms';
import { Exercise, BODY_PARTS_HIERARCHY, getBodyPartPath } from '../../../../core/types/training.types';
import { ExerciseService } from '../../services/exercise.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';

export interface ExerciseFormData {
  name: string;
  equipmentBrand: string;
  unilateral: boolean;
  spinalLoading?: boolean;
  isBodyweight?: boolean;
  isPublic: boolean;
  targets: { id?: string; bodyPart: string; targetValue: number }[];
}

@Component({
  standalone: true,
    selector: 'app-exercise-form',
    imports: [ReactiveFormsModule],
  template: `
    <div class="solid-card p-6 w-full max-w-2xl mx-auto">
      <h2 class="text-2xl font-bold mb-6 text-black dark:text-white">{{ isFormReadOnly ? 'Exercise Details' : (exercise() ? 'Edit Exercise' : 'New Exercise') }}</h2>
    
      @if (exercise()?.personalRecords?.length) {
        <div class="bg-yellow-50 dark:bg-yellow-500/10 border border-yellow-200 dark:border-yellow-500/20 rounded-xl p-4 mb-6">
          <h3 class="text-sm font-bold text-yellow-800 dark:text-yellow-500 mb-2 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
            </svg>
            Personal Records
          </h3>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            @for (pr of exercise()?.personalRecords; track pr.bucket) {
              <div class="bg-white dark:bg-gray-800 rounded-lg p-2.5 border border-yellow-100 dark:border-yellow-500/10 text-center shadow-sm">
                <div class="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">{{ pr.bucket }} Reps</div>
                <div class="font-bold text-gray-900 dark:text-white">{{ pr.weightKg }}kg &times; {{ pr.reps }}</div>
              </div>
            }
          </div>
        </div>
      }
    
      <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-6">
    
        <!-- Name with Autocomplete -->
        <div class="relative">
          <label for="name" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Exercise Name</label>
          <input
            id="name"
            type="text"
            formControlName="name"
            (input)="onNameInput($event)"
            (focus)="showSuggestions.set(suggestions().length > 0)"
            autocomplete="off"
            class="w-full px-4 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white solid-input"
            placeholder="e.g., Bench Press"
            >
          @if (form.get('name')?.invalid && form.get('name')?.touched) {
            <div class="text-accent-neg text-xs mt-1">
              Name is required (max 200 chars).
            </div>
          }
    
          <!-- Autocomplete Dropdown -->
          @if (showSuggestions() && suggestions().length > 0) {
            <div
              class="absolute z-20 w-full mt-1 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden"
              >
              @for (suggestion of suggestions(); track suggestion.id) {
                <button
                  type="button"
                  (mousedown)="selectSuggestion(suggestion)"
                  class="w-full text-left px-4 py-3 hover:bg-gray-100 dark:hover:bg-gray-700/80 transition-colors border-b border-gray-200 dark:border-gray-700/50 last:border-b-0"
                  >
                  <span class="text-black dark:text-white font-medium inline-flex items-center gap-1.5">
                    @if (suggestion.isPublic) {
                      <svg class="w-3.5 h-3.5 text-purple-500 dark:text-purple-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    }
                    {{ suggestion.name }}
                  </span>
                  @if (suggestion.equipmentBrand) {
                    <span class="text-gray-500 dark:text-gray-400 text-xs ml-2">({{ suggestion.equipmentBrand }})</span>
                  }
                  @if (suggestion.unilateral) {
                    <span class="ml-2 px-1.5 py-0.5 text-[10px] font-semibold bg-amber-500/20 text-amber-500 dark:text-amber-400 rounded">UNI</span>
                  }
                </button>
              }
            </div>
          }
        </div>
    
 
        <!-- Equipment Brand (optional) -->
        <div>
          <label for="equipmentBrand" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Equipment Brand
            <span class="text-gray-500 dark:text-gray-400 text-xs ml-1">(optional)</span>
          </label>
          <input
            id="equipmentBrand"
            type="text"
            formControlName="equipmentBrand"
            class="w-full px-4 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white solid-input"
            placeholder="e.g., Hammer Strength, Rogue, Life Fitness"
            >
        </div>
    
        <!-- Unilateral Checkbox -->
          <div class="flex items-center gap-3">
            <label class="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                formControlName="unilateral"
                class="sr-only peer"
                id="unilateral"
                >
              <div class="w-11 h-6 bg-gray-300 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-accent-pos rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-pos"></div>
            </label>
            <label for="unilateral" class="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
              Unilateral exercise
              <span class="text-gray-500 dark:text-gray-400 text-xs ml-1">(one side at a time)</span>
            </label>
          </div>
 
          <div class="flex items-center gap-3">
            <label class="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                formControlName="spinalLoading"
                class="sr-only peer"
                id="spinalLoading"
              >
              <div class="w-11 h-6 bg-gray-300 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-accent-pos rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-pos"></div>
            </label>
            <label for="spinalLoading" class="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
              Spinal Loading
              <span class="text-gray-500 dark:text-gray-400 text-xs ml-1">(significant axial load)</span>
            </label>
          </div>
 
          <div class="flex items-center gap-3">
            <label class="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                formControlName="isBodyweight"
                class="sr-only peer"
                id="isBodyweight"
              >
              <div class="w-11 h-6 bg-gray-300 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-accent-pos rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-pos"></div>
            </label>
            <label for="isBodyweight" class="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
              Bodyweight exercise
              <span class="text-gray-500 dark:text-gray-400 text-xs ml-1">(e.g., Pull-ups, Push-ups)</span>
            </label>
          </div>
        <!-- Public Checkbox (Admins Only) -->
        @if (authService.isAdmin) {
          <div class="flex items-center gap-3">
            <label class="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                formControlName="isPublic"
                class="sr-only peer"
                id="isPublic"
                >
              <div class="w-11 h-6 bg-gray-300 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-accent-pos rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-pos"></div>
            </label>
            <label for="isPublic" class="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
              Public exercise
              <span class="text-gray-500 dark:text-gray-400 text-xs ml-1">(visible to all users)</span>
            </label>
          </div>
        }
    
        <!-- Body Part Targets -->
          <div>
            <div class="flex justify-between items-center mb-2">
              <h3 class="block text-sm font-medium text-gray-700 dark:text-gray-300">Body Part Targets</h3>
              @if (!isFormReadOnly) {
                <button
                  type="button"
                  (click)="addTarget()"
                  class="text-xs px-3 py-1 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 rounded-lg text-black dark:text-white transition-colors border border-gray-300 dark:border-gray-600"
                  >
                  + Add Target
                </button>
              }
            </div>
            <div formArrayName="targets" class="space-y-3">
              @for (targetForm of targets.controls; track i; let i = $index) {
                <div [formGroupName]="i" class="flex gap-3 items-start bg-gray-50 dark:bg-gray-800/30 p-3 rounded-xl border border-gray-300 dark:border-gray-700/50">
                  <div class="flex-1 flex flex-col gap-2">
                    <select
                      formControlName="category"
                      (change)="onCategoryChange(i)"
                      class="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white"
                      >
                      <option value="" disabled>Select Region</option>
                      @for (cat of categories; track cat) {
                        <option [value]="cat">{{ cat }}</option>
                      }
                    </select>
                    @if (targetForm.get('category')?.value) {
                      <select
                        formControlName="group"
                        (change)="onGroupChange(i)"
                        class="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white"
                        >
                        <option value="" disabled>Select Muscle Group</option>
                        @for (grp of getGroupsFor(targetForm.get('category')?.value); track grp) {
                          <option [value]="grp">{{ grp }}</option>
                        }
                      </select>
                    }
                    @if (targetForm.get('group')?.value && getPartsFor(targetForm.get('category')?.value, targetForm.get('group')?.value).length > 1) {
                      <select
                        formControlName="bodyPart"
                        class="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white border-l-2 border-l-accent-pos"
                        >
                        <option value="" disabled>Select Specific Part</option>
                        @for (part of getPartsFor(targetForm.get('category')?.value, targetForm.get('group')?.value); track part) {
                          <option [value]="part">{{ part }}</option>
                        }
                      </select>
                    }
                  </div>
                  <div class="w-24">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1"
                      formControlName="targetValue"
                      class="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-accent-pos outline-none text-black dark:text-white"
                      placeholder="0.0-1.0"
                      >
                  </div>
                  @if (!isFormReadOnly) {
                    <button
                      type="button"
                      (click)="removeTarget(i)"
                      class="p-2 bg-accent-neg/10 text-accent-neg hover:bg-accent-neg/20 rounded-lg transition-colors border border-accent-neg/20"
                      title="Remove Target"
                      >
                      X
                    </button>
                  }
                </div>
              }
              @if (targets.length === 0) {
                <div class="text-sm text-gray-500 dark:text-gray-400 italic">
                  No body part targets added. This exercise won't count towards weekly volume.
                </div>
              }
            </div>
          </div>
 
        <div class="flex justify-end gap-3 pt-4 border-t border-gray-300 dark:border-gray-800">
          @if (isFormReadOnly) {
            <button
              type="button"
              (click)="cancelForm.emit()"
              class="px-6 py-2 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-black dark:text-white font-semibold rounded-xl transition-colors"
              >
              Close
            </button>
          } @else {
            <button
              type="button"
              (click)="cancelForm.emit()"
              class="px-4 py-2 text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors"
              >
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="form.invalid"
              class="px-6 py-2 bg-accent-pos hover:opacity-80 text-white font-semibold rounded-xl disabled:opacity-50 transition-colors solid-btn"
              >
              Save Exercise
            </button>
          }
        </div>
      </form>
    </div>
    `
})
export class ExerciseFormComponent implements OnInit {
  readonly exercise = input<Exercise | null>(null);
  readonly initialName = input<string>('');
  readonly saveExercise = output<ExerciseFormData>();
  readonly cancelForm = output<void>();

  private fb = inject(FormBuilder);
  private exerciseService = inject(ExerciseService);
  private destroyRef = inject(DestroyRef);
  authService = inject(AuthService);
  
  hierarchy = BODY_PARTS_HIERARCHY;
  categories = Object.keys(BODY_PARTS_HIERARCHY);
  suggestions = signal<Exercise[]>([]);
  showSuggestions = signal<boolean>(false);
  
  private searchSubject = new Subject<string>();

  form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    equipmentBrand: [''],
    unilateral: [false],
    spinalLoading: [false],
    isBodyweight: [false],
    isPublic: [false],
    targets: this.fb.array([])
  });

  get targets() {
    return this.form.get('targets') as FormArray;
  }

  readonly isReadOnly = input<boolean>(false);

  get isFormReadOnly(): boolean {
    if (this.isReadOnly()) return true;
    const ex = this.exercise();
    return !!(ex?.isPublic && !this.authService.isAdmin);
  }

  ngOnInit() {
    const exercise = this.exercise();
    if (exercise) {
      this.form.patchValue({
        name: exercise.name,
        equipmentBrand: exercise.equipmentBrand || '',
        unilateral: exercise.unilateral || false,
        isPublic: exercise.isPublic || false,
        spinalLoading: exercise.spinalLoading || false,
        isBodyweight: exercise.isBodyweight || false
      });
      
      exercise.targets.forEach(target => {
        const path = getBodyPartPath(target.bodyPart);
        this.targets.push(this.fb.group({
          id: [target.id],
          category: [path?.category || ''],
          group: [path?.group || ''],
          bodyPart: [target.bodyPart, Validators.required],
          targetValue: [target.targetValue, [Validators.required, Validators.min(0.1), Validators.max(1)]]
        }));
      });
    } else if (this.initialName()) {
      this.form.patchValue({
        name: this.initialName()
      });
    }

    if (this.isFormReadOnly) {
      this.form.disable();
    }

    // Set up autocomplete debounce with error recovery and destroy cleanup
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(query => {
        if (query.length < 2) {
          return of([]);
        }
        return this.exerciseService.searchExercises(query).pipe(
          catchError(() => of([]))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(results => {
      this.suggestions.set(results);
      this.showSuggestions.set(results.length > 0);
    });
  }

  onNameInput(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.searchSubject.next(value);
  }

  selectSuggestion(exercise: Exercise) {
    this.form.patchValue({ name: exercise.name });
    this.suggestions.set([]);
    this.showSuggestions.set(false);
  }

  addTarget() {
    this.targets.push(this.fb.group({
      category: [''],
      group: [''],
      bodyPart: ['', Validators.required],
      targetValue: [1.0, [Validators.required, Validators.min(0.1), Validators.max(1)]]
    }));
  }

  getGroupsFor(category: string): string[] {
    if (!category || !this.hierarchy[category as keyof typeof this.hierarchy]) return [];
    return Object.keys(this.hierarchy[category as keyof typeof this.hierarchy]);
  }

  getPartsFor(category: string, group: string): readonly string[] {
    if (!category || !group) return [];
    const catData = this.hierarchy[category as keyof typeof this.hierarchy] as Record<string, readonly string[]>;
    if (!catData) return [];
    return catData[group] || [];
  }

  onCategoryChange(index: number) {
    const targetGroup = this.targets.at(index);
    targetGroup.get('group')?.setValue('');
    targetGroup.get('bodyPart')?.setValue('');
  }

  onGroupChange(index: number) {
    const targetGroup = this.targets.at(index);
    const category = targetGroup.get('category')?.value;
    const group = targetGroup.get('group')?.value;
    const parts = this.getPartsFor(category, group);
    // If the group maps to exactly one body part, auto-select it (no need for a third picker)
    if (parts.length === 1) {
      targetGroup.get('bodyPart')?.setValue(parts[0]);
    } else {
      targetGroup.get('bodyPart')?.setValue('');
    }
  }

  removeTarget(index: number) {
    this.targets.removeAt(index);
  }

  onSubmit() {
    if (this.form.valid) {
      const formValue = this.form.value;
      this.saveExercise.emit(formValue);
    }
  }
}
