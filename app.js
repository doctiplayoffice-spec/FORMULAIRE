import { saveSubmission } from './firebase-config.js';

document.addEventListener('DOMContentLoaded', () => {
    // --- Splash Screen & Background Transitions ---
    setTimeout(() => {
        const splash = document.getElementById('splashScreen');
        if (splash) {
            splash.classList.add('fade-out');
        }
        document.body.classList.add('loaded');
    }, 3000);

    // --- DOM Elements ---
    const form = document.getElementById('multiStepForm');
    const steps = Array.from(document.querySelectorAll('.form-step'));
    const indicators = Array.from(document.querySelectorAll('.step-indicator'));
    
    // Navigation Buttons
    const btnPrev = document.getElementById('btnPrev');
    const btnNext = document.getElementById('btnNext');
    const btnSubmit = document.getElementById('btnSubmit');
    const formFooter = document.getElementById('formFooter');
    
    // Success State
    const successState = document.getElementById('successState');
    const btnRestart = document.getElementById('btnRestart');

    // --- State Variables ---
    let currentStep = 1;
    const totalSteps = steps.length;

    // --- Field Validation Helper ---
    function validateField(input) {
        const inputGroup = input.closest('.input-group');
        if (!inputGroup) return true;
        
        let isValid = true;
        
        // Date inputs validation
        if (input.type === 'date' && input.required) {
            const val = input.value.trim();
            isValid = !!val;
        }
        
        // Text inputs validation
        if (input.required && (input.type === 'date' || input.type === 'text')) {
            isValid = !!input.value.trim();
        }

        // Apply UI feedback classes to wrappers
        const wrapper = input.closest('.input-wrapper');
        if (wrapper) {
            if (isValid) {
                wrapper.classList.remove('invalid');
                wrapper.classList.add('valid');
                inputGroup.classList.remove('has-error');
            } else {
                wrapper.classList.remove('valid');
                wrapper.classList.add('invalid');
            }
        }

        return isValid;
    }

    // Real-time validation for standard text/date inputs
    const standardInputs = Array.from(form.querySelectorAll('input[type="date"], input[type="text"]'));
    standardInputs.forEach(input => {
        input.addEventListener('input', () => {
            validateField(input);
        });
        input.addEventListener('blur', () => {
            const isValid = validateField(input);
            const inputGroup = input.closest('.input-group');
            if (!isValid && inputGroup) {
                inputGroup.classList.add('has-error');
            }
        });
    });

    // --- Step validation ---
    function validateStep(stepNum) {
        const stepSection = document.getElementById(`step${stepNum}`);
        if (!stepSection) return true;
        
        let isStepValid = true;

        // 1. Validate standard text/date inputs
        const txtInputs = Array.from(stepSection.querySelectorAll('input[type="date"], input[type="text"]'));
        txtInputs.forEach(input => {
            const fieldValid = validateField(input);
            if (!fieldValid) {
                isStepValid = false;
                const inputGroup = input.closest('.input-group');
                if (inputGroup) inputGroup.classList.add('has-error');
            }
        });

        // 2. Validate standard radio questions
        const radioGroups = Array.from(stepSection.querySelectorAll('.radio-group'));
        radioGroups.forEach(group => {
            const radios = Array.from(group.querySelectorAll('input[type="radio"]'));
            if (radios.length > 0) {
                const name = radios[0].name;
                const checkedOption = group.querySelector(`input[name="${name}"]:checked`);
                if (!checkedOption) {
                    isStepValid = false;
                    group.classList.add('has-error');
                } else {
                    group.classList.remove('has-error');
                }
            }
        });

        // 3. Validate Grid tables
        const gridGroups = Array.from(stepSection.querySelectorAll('.grid-group'));
        gridGroups.forEach(gridGroup => {
            const table = gridGroup.querySelector('.grid-table');
            if (table) {
                const rows = Array.from(table.querySelectorAll('tbody tr'));
                let allRowsValid = true;

                rows.forEach(row => {
                    const radios = Array.from(row.querySelectorAll('input[type="radio"]'));
                    if (radios.length > 0) {
                        const name = radios[0].name;
                        const checkedInRow = row.querySelector(`input[name="${name}"]:checked`);
                        if (!checkedInRow) {
                            allRowsValid = false;
                            row.classList.add('row-invalid');
                        } else {
                            row.classList.remove('row-invalid');
                        }
                    }
                });

                if (!allRowsValid) {
                    isStepValid = false;
                    gridGroup.classList.add('has-error');
                } else {
                    gridGroup.classList.remove('has-error');
                }
            }
        });

        return isStepValid;
    }

    // Set up real-time listener to remove errors in radio buttons and grids
    form.addEventListener('change', (e) => {
        if (e.target.type === 'radio') {
            const radioGroup = e.target.closest('.radio-group');
            if (radioGroup) {
                radioGroup.classList.remove('has-error');
            }

            const row = e.target.closest('tr');
            if (row) {
                row.classList.remove('row-invalid');
                
                const table = row.closest('.grid-table');
                const gridGroup = table ? table.closest('.grid-group') : null;
                if (gridGroup) {
                    const invalidRows = table.querySelectorAll('tr.row-invalid');
                    if (invalidRows.length === 0) {
                        gridGroup.classList.remove('has-error');
                    }
                }
            }
        }
        saveProgress();
    });

    // --- Auto-Save to localStorage ---
    function saveProgress() {
        try {
            const data = {};
            // Gather standard text/date inputs
            const textFields = form.querySelectorAll('input[type="text"], input[type="date"]');
            textFields.forEach(field => {
                if (field.value) data[field.id || field.name] = field.value;
            });
            
            // Gather all checked radio buttons
            const checkedRadios = form.querySelectorAll('input[type="radio"]:checked');
            checkedRadios.forEach(radio => {
                data[radio.name] = radio.value;
            });
            
            localStorage.setItem('prostate_form_autosave', JSON.stringify(data));
            localStorage.setItem('prostate_form_step', currentStep);
        } catch (e) {
            console.error('Error saving progress to localStorage', e);
        }
    }

    function loadSavedData() {
        try {
            const savedDataStr = localStorage.getItem('prostate_form_autosave');
            if (savedDataStr) {
                const data = JSON.parse(savedDataStr);
                Object.keys(data).forEach(key => {
                    const value = data[key];
                    // Find by id first (for text fields like todayDate, fullName, birthDate)
                    const elById = document.getElementById(key);
                    if (elById) {
                        elById.value = value;
                        // Trigger input event to update validation state/icon
                        elById.dispatchEvent(new Event('input', { bubbles: true }));
                    } else {
                        // Find radio buttons by name and value
                        const radio = form.querySelector(`input[name="${key}"][value="${value}"]`);
                        if (radio) {
                            radio.checked = true;
                        }
                    }
                });
            }

            const savedStep = localStorage.getItem('prostate_form_step');
            if (savedStep) {
                currentStep = parseInt(savedStep, 10) || 1;
            }
        } catch (e) {
            console.error('Error loading saved data from localStorage', e);
        }
    }

    function clearSavedData() {
        try {
            localStorage.removeItem('prostate_form_autosave');
            localStorage.removeItem('prostate_form_step');
        } catch (e) {
            console.error('Error clearing localStorage data', e);
        }
    }

    // --- Navigation Flow ---
    function updateStepUI() {
        // Toggle Step Visibilities
        steps.forEach((step, idx) => {
            const stepNum = idx + 1;
            if (stepNum === currentStep) {
                step.classList.add('active');
            } else {
                step.classList.remove('active');
            }
        });

        // Update Step Indicators (Pills)
        indicators.forEach((indicator, idx) => {
            const stepNum = idx + 1;
            indicator.classList.remove('active', 'completed');
            
            if (stepNum === currentStep) {
                indicator.classList.add('active');
            } else if (stepNum < currentStep) {
                indicator.classList.add('completed');
            }
        });

        // Update Navigation Button Visibilities (RTL aligned, btnNext is on left, btnPrev is on right)
        if (currentStep === 1) {
            btnPrev.classList.add('hidden');
            btnNext.classList.remove('hidden');
            btnSubmit.classList.add('hidden');
        } else if (currentStep === totalSteps) {
            btnPrev.classList.remove('hidden');
            btnNext.classList.add('hidden');
            btnSubmit.classList.remove('hidden');
        } else {
            btnPrev.classList.remove('hidden');
            btnNext.classList.remove('hidden');
            btnSubmit.classList.add('hidden');
        }
    }

    // Button Click: Next
    btnNext.addEventListener('click', () => {
        if (validateStep(currentStep)) {
            currentStep++;
            updateStepUI();
            saveProgress();
            // Scroll back to top of container for better UX on mobile
            document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
        }
    });

    // Button Click: Prev
    btnPrev.addEventListener('click', () => {
        if (currentStep > 1) {
            currentStep--;
            updateStepUI();
            saveProgress();
            document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
        }
    });

    // Extract values helper
    function getRadioValue(name) {
        const checked = form.querySelector(`input[name="${name}"]:checked`);
        return checked ? checked.value : null;
    }

    function getGridValues(tableSelector) {
        const table = form.querySelector(tableSelector);
        const values = {};
        if (table) {
            const rows = Array.from(table.querySelectorAll('tbody tr'));
            rows.forEach(row => {
                const rowKey = row.dataset.row;
                const checked = row.querySelector('input[type="radio"]:checked');
                values[rowKey] = checked ? checked.value : null;
            });
        }
        return values;
    }

    // Form Submission
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Final step validation
        if (validateStep(currentStep)) {
            // Enable loading state on submit button
            btnSubmit.classList.add('loading');
            btnSubmit.disabled = true;
            btnPrev.disabled = true;

            // Structure all data to save
            const medicalData = {
                metadata: {
                    todayDate: document.getElementById('todayDate').value,
                    fullName: document.getElementById('fullName').value || '익명 (Anonymous)',
                    birthDate: document.getElementById('birthDate').value
                },
                urinaryStatus: {
                    urinaryLeak: getRadioValue('urinary_leak'),
                    bloodInUrine: getRadioValue('blood_in_urine'),
                    painDuringUrination: getRadioValue('pain_during_urination'),
                    urinaryControl: getRadioValue('urinary_control'),
                    padsNeeded: getRadioValue('pads_needed'),
                    urinaryProblemsGrid: getGridValues('table[data-grid="urinary_problems"]'),
                    urinaryGeneralBother: getRadioValue('urinary_general_bother')
                },
                bowelHabits: {
                    bowelUrgency: getRadioValue('bowel_urgency'),
                    bowelLeak: getRadioValue('bowel_leak'),
                    diarrhea: getRadioValue('diarrhea'),
                    bloodInStool: getRadioValue('blood_in_stool'),
                    painfulBowel: getRadioValue('painful_bowel'),
                    bowelFrequency: getRadioValue('bowel_frequency'),
                    abdominalPain: getRadioValue('abdominal_pain'),
                    bowelProblemsGrid: getGridValues('table[data-grid="bowel_problems"]'),
                    bowelGeneralBother: getRadioValue('bowel_general_bother')
                },
                sexualAbility: {
                    sexualRatingsGrid: getGridValues('table[data-grid="sexual_ratings"]'),
                    erectionQuality: getRadioValue('erection_quality'),
                    erectionFrequency: getRadioValue('erection_frequency'),
                    morningErection: getRadioValue('morning_erection'),
                    sexualActivity: getRadioValue('sexual_activity'),
                    intercourse: getRadioValue('intercourse'),
                    sexualFunctionOverall: getRadioValue('sexual_function_overall'),
                    sexualProblemsGrid: getGridValues('table[data-grid="sexual_problems"]'),
                    sexualGeneralBother: getRadioValue('sexual_general_bother')
                },
                hormonalStatusAndSatisfaction: {
                    hotFlashes: getRadioValue('hot_flashes'),
                    breastPain: getRadioValue('breast_pain'),
                    depression: getRadioValue('depression'),
                    lowEnergy: getRadioValue('low_energy'),
                    weightChange: getRadioValue('weight_change'),
                    hormonalProblemsGrid: getGridValues('table[data-grid="hormonal_problems"]'),
                    treatmentSatisfaction: getRadioValue('treatment_satisfaction')
                }
            };

            try {
                // Send to Firebase
                await saveSubmission(medicalData);

                // Clear auto-save progress
                clearSavedData();

                // Hide Steps & Navigation Footer
                steps.forEach(step => step.classList.remove('active'));
                formFooter.classList.add('hidden');
                indicators.forEach(indicator => {
                    indicator.classList.add('completed');
                });

                // Show Success Screen
                successState.classList.add('active');
                document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
            } catch (err) {
                alert("وقع خطأ أثناء حفظ بياناتك. يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً.");
            } finally {
                // Remove loading state
                btnSubmit.classList.remove('loading');
                btnSubmit.disabled = false;
                btnPrev.disabled = false;
            }
        } else {
            // Scroll to the first error in the step
            const firstError = document.querySelector('.has-error, .row-invalid');
            if (firstError) {
                firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    });

    // Button Click: Restart Form
    if (btnRestart) {
        btnRestart.addEventListener('click', () => {
            // Reset Form Fields
            form.reset();
            clearSavedData();
            
            // Reset UI States
            const wrappers = Array.from(form.querySelectorAll('.input-wrapper'));
            wrappers.forEach(w => w.classList.remove('valid', 'invalid'));
            
            const groups = Array.from(form.querySelectorAll('.input-group, tr'));
            groups.forEach(g => g.classList.remove('has-error', 'row-invalid'));

            // Show First Step
            successState.classList.remove('active');
            formFooter.classList.remove('hidden');
            currentStep = 1;
            updateStepUI();
            document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
        });
    }

    // Initialize UI and load saved data
    loadSavedData();
    updateStepUI();
});
