import {
  Chrome,
  Facebook,
  Github,
  Instagram,
  Linkedin,
  Twitter,
} from "lucide-react"

import { Button } from "#components/reui/ui/button"

export function Pattern() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Google"
        data-testid="social-button-google"
      >
        <Chrome aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="Facebook"
        data-testid="social-button-facebook"
      >
        <Facebook aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="Twitter"
        data-testid="social-button-twitter"
      >
        <Twitter aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="GitHub"
        data-testid="social-button-github"
      >
        <Github aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="LinkedIn"
        data-testid="social-button-linkedin"
      >
        <Linkedin aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="Instagram"
        data-testid="social-button-instagram"
      >
        <Instagram aria-hidden="true" />
      </Button>
    </div>
  )
}