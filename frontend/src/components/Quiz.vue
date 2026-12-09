<template>
  <div class="quiz-question">
    <p>
      <strong>{{ index + 1 }}. {{ question.question_text || question.question }}</strong>
      <span v-if="question.marks" class="muted">({{ question.marks }} mark{{ question.marks === 1 ? '' : 's' }})</span>
    </p>
    <p v-if="isMultiple" class="muted">Select all correct answers.</p>
    <template v-if="isMultiple">
      <label v-for="opt in question.options || []" :key="opt.id" class="quiz-option">
        <input type="checkbox" :value="String(opt.id)" :checked="selected.includes(String(opt.id))" @change="onToggle(String(opt.id), ($event.target as HTMLInputElement).checked)" />
        {{ opt.option_text }}
      </label>
    </template>
    <template v-else>
      <label v-for="opt in question.options || []" :key="opt.id" class="quiz-option">
        <input type="radio" :name="`q-${question.id}`" :value="String(opt.id)" :checked="selected[0] === String(opt.id)" @change="emit('update:modelValue', [String(opt.id)])" />
        {{ opt.option_text }}
      </label>
    </template>
    <p v-if="!(question.options || []).length" class="muted">No options for this question.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { QuizQuestion } from '../api/client'

const props = defineProps<{
  question: QuizQuestion
  index: number
  modelValue: string[]
}>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>()

const selected = computed(() => props.modelValue || [])
const isMultiple = computed(() => props.question.question_type === 'multiple')

function onToggle(id: string, checked: boolean) {
  const next = checked ? [...selected.value, id] : selected.value.filter((v) => v !== id)
  emit('update:modelValue', next)
}
</script>
