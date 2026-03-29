'use client'

import { Trash2, Wand2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { FC, useMemo, useState, useTransition } from 'react'

import {
  createRestaurantFromOnboarding,
  getItemsFromImages
} from '../../actions/restaurants'

import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { Textarea } from '~/components/ui/textarea'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { toastErrorMessage, toastSuccessMessage } from '~/lib/toast-message'

const MENU_ITEM_TYPES = ['veg', 'non_veg', 'egg', 'vegan'] as const
type MenuItemType = (typeof MENU_ITEM_TYPES)[number]

type MenuItemDraft = {
  name: string
  type: MenuItemType
  category: { name: string; description?: string }
  description?: string
  price: number
}

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

const guessTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const RestaurantOnboarding: FC<{
  user: { email?: string | null; phone?: string | null }
}> = ({ user }) => {
  const router = useRouter()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [images, setImages] = useState<File[]>([])
  const [menuItems, setMenuItems] = useState<MenuItemDraft[]>([])
  const [isGenerating, startGenerating] = useTransition()

  const [restaurant, setRestaurant] = useState({
    name: '',
    slug: '',
    phone: user.phone || '',
    email: user.email || '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    currencyCode: 'INR',
    timezone: guessTimezone()
  })

  const createMutation = useSafeActionMutation(createRestaurantFromOnboarding, {
    onSuccess: data => {
      if (!data?.restaurantId) {
        toastErrorMessage('Failed to create restaurant. Please try again.')
        return
      }
      toastSuccessMessage('Restaurant created')
      router.push(`/app/${data.restaurantId}/dashboard`)
    },
    onError: error => {
      toastErrorMessage(error.message)
    }
  })

  const detailsMissing = useMemo(() => {
    const required = [
      restaurant.name,
      restaurant.slug,
      restaurant.addressLine1,
      restaurant.city,
      restaurant.postalCode,
      restaurant.country,
      restaurant.currencyCode,
      restaurant.timezone
    ]
    return required.some(v => !v.trim())
  }, [restaurant])

  const stepBadges = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant={step === 1 ? 'default' : 'outline'}>1. Details</Badge>
      <Badge variant={step === 2 ? 'default' : 'outline'}>2. Import menu</Badge>
      <Badge variant={step === 3 ? 'default' : 'outline'}>3. Review</Badge>
    </div>
  )

  const updateMenuItem = (index: number, patch: Partial<MenuItemDraft>) => {
    setMenuItems(current =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item))
    )
  }

  const removeMenuItem = (index: number) => {
    setMenuItems(current => current.filter((_, i) => i !== index))
  }

  const onGenerateItems = () => {
    if (!images.length) {
      toastErrorMessage('Please upload at least one menu image.')
      return
    }

    startGenerating(async () => {
      try {
        const formData = new FormData()
        images.forEach(image => formData.append('images', image))

        const items = await getItemsFromImages(formData)

        if (!items?.length) {
          toastErrorMessage('No items found in the images.')
          return
        }

        setMenuItems(
          items.map(item => ({
            name: item.name,
            type: item.type as MenuItemType,
            category: {
              name: item.category.name,
              description: item.category.description
            },
            description: item.description,
            price: item.price
          }))
        )

        setStep(3)
      } catch (err) {
        console.error(err)
        toastErrorMessage('Failed to extract menu items. Please try again.')
      }
    })
  }

  const onCreate = () => {
    if (!menuItems.length) {
      toastErrorMessage('Please add at least one menu item.')
      return
    }

    createMutation.mutate({
      restaurant: {
        name: restaurant.name,
        slug: restaurant.slug,
        phone: restaurant.phone || undefined,
        email: restaurant.email || undefined,
        addressLine1: restaurant.addressLine1,
        addressLine2: restaurant.addressLine2 || undefined,
        city: restaurant.city,
        state: restaurant.state || undefined,
        postalCode: restaurant.postalCode,
        country: restaurant.country,
        currencyCode: restaurant.currencyCode,
        timezone: restaurant.timezone
      },
      menuItems: menuItems.map(item => ({
        name: item.name,
        type: item.type,
        category: item.category,
        description: item.description,
        price: item.price
      }))
    })
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeading
        title="Create your restaurant"
        description="Add your restaurant details, import your menu from photos, and start managing everything from your dashboard."
      >
        {stepBadges}
      </PageHeading>

      {step === 1 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Restaurant details</CardTitle>
            <CardDescription>
              These details are used for invoices, menus, and settings.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <div className="grid gap-4 @md:grid-cols-2">
                <Field>
                  <FieldContent>
                    <FieldTitle>Name</FieldTitle>
                    <Input
                      value={restaurant.name}
                      onChange={e => {
                        const name = e.target.value
                        setRestaurant(prev => ({
                          ...prev,
                          name,
                          slug: prev.slug ? prev.slug : slugify(name)
                        }))
                      }}
                      placeholder="e.g. Twilight Cafe"
                    />
                    <FieldDescription>Shown to customers.</FieldDescription>
                  </FieldContent>
                </Field>

                <Field>
                  <FieldContent>
                    <FieldTitle>Slug</FieldTitle>
                    <Input
                      value={restaurant.slug}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          slug: slugify(e.target.value)
                        }))
                      }
                      placeholder="twilight-cafe"
                    />
                    <FieldDescription>
                      Used in URLs. Only letters, numbers, and dashes.
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </div>

              <div className="grid gap-4 @md:grid-cols-2">
                <Field>
                  <FieldContent>
                    <FieldTitle>Phone (optional)</FieldTitle>
                    <Input
                      value={restaurant.phone}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          phone: e.target.value
                        }))
                      }
                      placeholder="+1 555 123 456"
                    />
                  </FieldContent>
                </Field>
                <Field>
                  <FieldContent>
                    <FieldTitle>Email (optional)</FieldTitle>
                    <Input
                      value={restaurant.email}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          email: e.target.value
                        }))
                      }
                      placeholder="hello@twilightcafe.com"
                    />
                  </FieldContent>
                </Field>
              </div>

              <Field>
                <FieldContent>
                  <FieldTitle>Address line 1</FieldTitle>
                  <Input
                    value={restaurant.addressLine1}
                    onChange={e =>
                      setRestaurant(prev => ({
                        ...prev,
                        addressLine1: e.target.value
                      }))
                    }
                    placeholder="Street address"
                  />
                </FieldContent>
              </Field>

              <Field>
                <FieldContent>
                  <FieldTitle>Address line 2 (optional)</FieldTitle>
                  <Input
                    value={restaurant.addressLine2}
                    onChange={e =>
                      setRestaurant(prev => ({
                        ...prev,
                        addressLine2: e.target.value
                      }))
                    }
                    placeholder="Apartment, suite, unit"
                  />
                </FieldContent>
              </Field>

              <div className="grid gap-4 @md:grid-cols-3">
                <Field>
                  <FieldContent>
                    <FieldTitle>City</FieldTitle>
                    <Input
                      value={restaurant.city}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          city: e.target.value
                        }))
                      }
                    />
                  </FieldContent>
                </Field>
                <Field>
                  <FieldContent>
                    <FieldTitle>State (optional)</FieldTitle>
                    <Input
                      value={restaurant.state}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          state: e.target.value
                        }))
                      }
                    />
                  </FieldContent>
                </Field>
                <Field>
                  <FieldContent>
                    <FieldTitle>Postal code</FieldTitle>
                    <Input
                      value={restaurant.postalCode}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          postalCode: e.target.value
                        }))
                      }
                    />
                  </FieldContent>
                </Field>
              </div>

              <div className="grid gap-4 @md:grid-cols-3">
                <Field>
                  <FieldContent>
                    <FieldTitle>Country</FieldTitle>
                    <Input
                      value={restaurant.country}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          country: e.target.value
                        }))
                      }
                      placeholder="e.g. India"
                    />
                  </FieldContent>
                </Field>
                <Field>
                  <FieldContent>
                    <FieldTitle>Currency code</FieldTitle>
                    <Input
                      value={restaurant.currencyCode}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          currencyCode: e.target.value.toUpperCase()
                        }))
                      }
                      placeholder="INR"
                      maxLength={3}
                    />
                    <FieldDescription>3-letter ISO code.</FieldDescription>
                  </FieldContent>
                </Field>
                <Field>
                  <FieldContent>
                    <FieldTitle>Timezone</FieldTitle>
                    <Input
                      value={restaurant.timezone}
                      onChange={e =>
                        setRestaurant(prev => ({
                          ...prev,
                          timezone: e.target.value
                        }))
                      }
                      placeholder="Asia/Kolkata"
                    />
                  </FieldContent>
                </Field>
              </div>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-end">
            <Button
              size="lg"
              disabled={detailsMissing}
              onClick={() => setStep(2)}
            >
              Continue
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Import your menu</CardTitle>
            <CardDescription>
              Upload photos of your menu and we’ll extract items automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel>
                  <FieldContent>
                    <FieldTitle>Menu images</FieldTitle>
                    <Input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={e => {
                        const files = Array.from(e.target.files || [])
                        setImages(files)
                      }}
                    />
                    <FieldDescription>
                      Upload clear photos. Multiple pages are supported.
                    </FieldDescription>
                  </FieldContent>
                </FieldLabel>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-between">
            <Button variant="outline" size="lg" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              size="lg"
              onClick={onGenerateItems}
              disabled={isGenerating || !images.length}
            >
              <Wand2 />
              {isGenerating ? 'Extracting…' : 'Extract items'}
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Review menu items</CardTitle>
            <CardDescription>
              Confirm the extracted items before creating your restaurant.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              {menuItems.map((item, index) => (
                <Card key={index} size="sm" className="gap-4">
                  <CardHeader className="gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="text-sm">
                          Item {index + 1}
                        </CardTitle>
                        <CardDescription className="truncate">
                          Edit any fields that look wrong.
                        </CardDescription>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeMenuItem(index)}
                        aria-label="Remove item"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3 @md:grid-cols-2">
                    <Field>
                      <FieldContent>
                        <FieldTitle>Name</FieldTitle>
                        <Input
                          value={item.name}
                          onChange={e =>
                            updateMenuItem(index, { name: e.target.value })
                          }
                        />
                      </FieldContent>
                    </Field>
                    <Field>
                      <FieldContent>
                        <FieldTitle>Type</FieldTitle>
                        <Select
                          value={item.type}
                          onValueChange={value =>
                            updateMenuItem(index, {
                              type: value as MenuItemType
                            })
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            {MENU_ITEM_TYPES.map(type => (
                              <SelectItem key={type} value={type}>
                                {type}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FieldContent>
                    </Field>

                    <Field>
                      <FieldContent>
                        <FieldTitle>Category</FieldTitle>
                        <Input
                          value={item.category.name}
                          onChange={e =>
                            updateMenuItem(index, {
                              category: {
                                ...item.category,
                                name: e.target.value
                              }
                            })
                          }
                        />
                      </FieldContent>
                    </Field>

                    <Field>
                      <FieldContent>
                        <FieldTitle>Price</FieldTitle>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={
                            Number.isFinite(item.price)
                              ? String(item.price)
                              : ''
                          }
                          onChange={e => {
                            const next = Number(e.target.value)
                            updateMenuItem(index, {
                              price: Number.isFinite(next) ? next : 0
                            })
                          }}
                        />
                      </FieldContent>
                    </Field>

                    <Field className="@md:col-span-2">
                      <FieldContent>
                        <FieldTitle>Description (optional)</FieldTitle>
                        <Textarea
                          value={item.description || ''}
                          onChange={e =>
                            updateMenuItem(index, {
                              description: e.target.value
                            })
                          }
                          rows={3}
                        />
                      </FieldContent>
                    </Field>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
          <CardFooter className="justify-between">
            <Button variant="outline" size="lg" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button
              size="lg"
              onClick={onCreate}
              disabled={createMutation.isPending || menuItems.length === 0}
            >
              {createMutation.isPending ? 'Creating…' : 'Create & continue'}
            </Button>
          </CardFooter>
        </Card>
      ) : null}
    </div>
  )
}
