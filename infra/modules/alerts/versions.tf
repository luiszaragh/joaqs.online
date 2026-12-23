terraform {
  required_version = ">= 1.11"

  required_providers {
    # A floor only; the ceiling is in the root's versions.tf.
    aws = {
      source  = "hashicorp/aws"
      version = ">= 6.0"
    }
  }
}
