variable "project" {
  description = "Name prefix for every resource in this module."
  type        = string
}

variable "function_name" {
  description = "The chat function whose errors and throttles are watched."
  type        = string
}

variable "log_group_name" {
  description = "Its log group, searched for errors the handler caught."
  type        = string
}

variable "alert_email" {
  description = "Where alarms are mailed, once the SNS confirmation link is clicked."
  type        = string
}
