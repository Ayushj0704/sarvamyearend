import { useState } from 'react'
import { AppLink } from '../../../app/router.jsx'
import ProjectForm from '../ProjectForm.jsx'
import {
  addProject,
  updateProjectProfile,
} from '../operations.js'
import { createEmptyProfile } from '../model.js'

function ProjectFormPage({ mode, project, store, onSaveStore, onSaved }) {
  const [saveError, setSaveError] = useState('')
  const isEdit = mode === 'edit'

  function handleSubmit(profile) {
    setSaveError('')
    const now = new Date().toISOString()

    try {
      const result = isEdit
        ? updateProjectProfile(store, project.id, profile, { now })
        : addProject(store, profile, { now })
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setSaveError(saved.message)
        return
      }
      onSaved(result.project.id)
    } catch (error) {
      if (error?.name === 'ProjectNotFoundError') {
        setSaveError(
          'This project no longer exists in this browser. Go back to your projects and try again.',
        )
        return
      }
      if (error?.name === 'ProfileValidationError') {
        const firstError = Object.values(error.errors ?? {})[0]
        setSaveError(firstError || 'Please check the project details and try again.')
        return
      }
      setSaveError('Something went wrong while saving this project. Please try again.')
    }
  }

  const backTo = isEdit
    ? `/projects/${encodeURIComponent(project.id)}`
    : '/'

  return (
    <div className="max-w-2xl">
      <AppLink
        to={backTo}
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
      >
        <span aria-hidden="true">&larr;</span>
        {isEdit ? 'Back to project' : 'All projects'}
      </AppLink>

      <header className="mt-5">
        <p className="text-xs font-semibold tracking-[0.2em] text-stone-500 uppercase">
          {isEdit ? 'Edit profile' : 'New project'}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-stone-900 sm:text-4xl">
          {isEdit ? 'Edit project profile' : 'Create a project'}
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-stone-600">
          {isEdit
            ? 'Update your business details. Future ads will use these saved details.'
            : 'Tell AutoAd about your business once. Every ad you make will use these details automatically.'}
        </p>
      </header>

      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <ProjectForm
          initialProfile={isEdit ? project.profile : createEmptyProfile()}
          submitLabel={isEdit ? 'Save changes' : 'Save project'}
          cancelTo={backTo}
          onSubmit={handleSubmit}
          submitError={saveError}
        />
      </div>
    </div>
  )
}

export default ProjectFormPage
