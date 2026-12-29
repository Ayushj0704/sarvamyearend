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
    : '/projects'

  return (
    <div className="max-w-6xl">
      <AppLink
        to={backTo}
        className="ui-quiet-link inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
      >
        <span aria-hidden="true">&larr;</span>
        {isEdit ? 'Back to project' : 'All projects'}
      </AppLink>

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
        <header className="ui-edit-intro lg:sticky lg:top-28">
          <p className="ui-kicker">
            {isEdit ? 'Edit profile' : 'New project'}
          </p>
          <h1 className="mt-3 font-editorial text-[clamp(2.8rem,5.4vw,4.8rem)] leading-[0.92] tracking-[-0.03em] text-balance text-ink">
            {isEdit ? 'Edit project profile' : 'Create a project'}
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-pretty text-ink-soft sm:text-lg">
            {isEdit
              ? 'Update your business details. Future ads will use these saved details.'
              : 'Tell AutoAd about your business once. Every ad you make will use these details automatically.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="ui-tag ui-tag-solid">Saved facts ground every ad</span>
            <span className="ui-tag">Optional logo, product and social links</span>
          </div>
          <p className="mt-4 max-w-md rounded-2xl border border-ink/10 bg-paper-light/65 p-4 text-sm leading-relaxed text-ink-soft">
            The app interface stays in English. The ad language you choose here
            applies to generated ad copy, ideas, scripts and voiceover, not to
            the app controls.
          </p>
        </header>

        <div className="ui-card ui-card-accent rounded-3xl border border-ink/12 bg-white p-5 shadow-sm sm:p-8">
          <ProjectForm
            initialProfile={isEdit ? project.profile : createEmptyProfile()}
            submitLabel={isEdit ? 'Save changes' : 'Save project'}
            cancelTo={backTo}
            onSubmit={handleSubmit}
            submitError={saveError}
          />
        </div>
      </div>
    </div>
  )
}

export default ProjectFormPage
