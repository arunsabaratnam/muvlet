import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { colors, fonts } from '@/constants/theme';
import { useDb } from '@/lib/db/context';

import { BackButton } from '../add/back-button';
import { CloseButton } from '../add/close-button';
import { PlusIcon } from '../add/plus-icon';
import { Checkbox } from '../checkbox';
import { MealThumb } from '../home/meal-row';
import { whenNow } from '../log/copy';
import { SLOT_LABELS } from '../log/dates';
import { useFoodLog } from '../log/store';
import type { LogItem } from '../log/types';
import { MealItems } from '../meal/meal-items';
import { MealTotals } from '../meal/meal-totals';
import { useMealDraft } from '../photos/meal-draft';
import { PhotoSourceSheet } from '../photos/photo-source-sheet';
import { deletePhoto, photoSource } from '../photos/photos';
import { food as foodStyles, plateColors, TEXT_GROWTH } from '../styles';
import { useLeaveGuard } from '../leave-guard';
import { useBusy } from '@/lib/use-busy';

import {
  deleteSavedMeal,
  entryForSavedMeal,
  getSavedMeal,
  perServing,
  saveSavedMeal,
  stepMakes,
  type SavedMeal,
} from './saved-meals';

type Params = { id?: string; day?: string };

const servingsText = (n: number) => (n === 1 ? '1 serving' : `${n} servings`);

/** New meal (no `id`) or Edit meal: a saved meal's name, photo, servings and ingredients. */
export default function MealEditorScreen() {
  const { id } = useLocalSearchParams<Params>();
  const db = useDb();
  const [saved, setSaved] = useState<SavedMeal | null | undefined>(id ? undefined : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!id) return;
    let live = true;
    getSavedMeal(db, id).then(
      (meal) => live && setSaved(meal),
      () => {
        if (!live) return;
        setFailed(true);
        setSaved(null);
      },
    );
    return () => {
      live = false;
    };
  }, [db, id]);

  if (saved === undefined) return <SafeAreaView style={foodStyles.screen} />;
  if (id && saved === null) {
    return (
      <SafeAreaView edges={['top']} style={foodStyles.screen}>
        <View style={foodStyles.content}>
          <BackButton />
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.muted}>
            {failed ? "Couldn't load this meal" : "This meal isn't saved any more"}
          </Text>
        </View>
      </SafeAreaView>
    );
  }
  return <MealEditor saved={saved} />;
}

function MealEditor({ saved }: { saved: SavedMeal | null }) {
  const { day } = useLocalSearchParams<Params>();
  const db = useDb();
  const log = useFoodLog();
  const draft = useMealDraft();
  const { busy, run } = useBusy();

  const [name, setName] = useState(saved?.name ?? '');
  const [makes, setMakes] = useState(saved?.makes ?? 1);
  const [photo, setPhoto] = useState<string | null>(saved?.photoUri ?? null);
  const [alsoLog, setAlsoLog] = useState(true);
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const done = useRef(false);
  // While a save runs, and once the meal is saved, its photo stays whatever happens next.
  const saving = useRef(false);
  const mealId = useRef<string | null>(saved?.id ?? null);
  const savedPhoto = useRef<string | null>(saved?.photoUri ?? null);
  const [when] = useState(() => whenNow(day));

  // The ingredients live in the draft, so Search can add to them. An edit starts from the meal's.
  const start = useEffectEvent(() => {
    draft.update(
      (saved?.items ?? []).map((item, i): LogItem => ({ ...item, id: `saved-${i}`, entryId: '' })),
    );
  });
  useEffect(() => start(), []);

  const isNew = (p: string | null) => !!p && p !== savedPhoto.current;
  // Leaving asks first once anything differs from the saved meal (or anything's been entered for
  // a new one); once the screen really goes, a photo nobody kept is deleted.
  const ingredients = draft.items.map(({ id: _id, entryId: _entryId, ...item }) => item);
  const changed =
    name !== (saved?.name ?? '') ||
    makes !== (saved?.makes ?? 1) ||
    photo !== (saved?.photoUri ?? null) ||
    JSON.stringify(ingredients) !== JSON.stringify(saved?.items ?? []);
  const { allowLeave } = useLeaveGuard(changed, {
    onLeave: () => {
      if (!done.current && !saving.current && isNew(photo)) deletePhoto(photo);
      draft.clear();
    },
    ...(saved ? {} : { title: 'Discard this meal?', message: "What you've added won't be kept." }),
  });

  const canSave = !busy && name.trim() !== '' && draft.items.length > 0;

  const save = () =>
    run(async () => {
      saving.current = true;
      try {
        // A retry after a failed log updates the meal it already saved rather than adding another.
        const meal = await saveSavedMeal(db, {
          id: mealId.current ?? undefined,
          name: name.trim(),
          photoUri: photo,
          makes,
          items: draft.items.map(({ id: _id, entryId: _entryId, ...item }) => ({ ...item, extra: false })),
        });
        mealId.current = meal.id;
        savedPhoto.current = photo;
        if (!saved && alsoLog) await log.add(entryForSavedMeal(meal, 1, when));
      } catch {
        Alert.alert("Couldn't save that", 'Check your phone has space, then try again.');
        return;
      } finally {
        saving.current = false;
      }
      done.current = true;
      draft.clear();
      allowLeave();
      if (saved) router.back();
      else router.dismissTo('/food');
    });

  const confirmDelete = () =>
    Alert.alert(`Delete ${saved!.name}?`, "Meals you've logged stay.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            try {
              await deleteSavedMeal(db, saved!.id);
            } catch {
              Alert.alert("Couldn't delete that", 'Check your phone has space, then try again.');
              return;
            }
            done.current = true;
            draft.clear();
            allowLeave();
            router.dismissTo('/food');
          }),
      },
    ]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={foodStyles.screen}>
      <ScrollView contentContainerStyle={foodStyles.content} keyboardShouldPersistTaps="handled">
        {saved ? <BackButton /> : <CloseButton />}
        <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_GROWTH} style={foodStyles.title}>
          {saved ? 'Edit meal' : 'New meal'}
        </Text>

        <View style={[foodStyles.card, styles.nameCard]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change photo"
            onPress={() => setChoosingPhoto(true)}
            style={styles.photo}>
            {photo ? (
              <Image source={{ uri: photoSource(photo) ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <MealThumb uri={null} size={64} />
            )}
          </Pressable>
          <View style={styles.nameField}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.nameLabel}>
              Name
            </Text>
            <TextInput
              maxFontSizeMultiplier={TEXT_GROWTH}
              accessibilityLabel="Meal name"
              value={name}
              onChangeText={setName}
              placeholder="My turkey chili"
              placeholderTextColor={colors.textFaint}
              style={styles.name}
            />
          </View>
        </View>

        <View style={[foodStyles.card, styles.makes]}>
          <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.makesLabel}>
            Makes
          </Text>
          <View style={styles.stepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fewer servings"
              accessibilityState={{ disabled: makes <= 1 }}
              disabled={makes <= 1}
              onPress={() => setMakes(stepMakes(makes, -1))}
              style={styles.step}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path d="M5 12h14" stroke={colors.text} strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
            </Pressable>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.makesValue}>
              {servingsText(makes)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More servings"
              accessibilityState={{ disabled: makes >= 50 }}
              disabled={makes >= 50}
              onPress={() => setMakes(stepMakes(makes, 1))}
              style={styles.step}>
              <PlusIcon color={colors.text} />
            </Pressable>
          </View>
        </View>

        <MealItems
          items={draft.items}
          onChange={draft.update}
          heading="Ingredients"
          addLabel="Add ingredient"
          onAddItem={() => router.push({ pathname: '/log/search', params: { addTo: 'draft' } })}
        />

        <MealTotals totals={perServing({ items: draft.items, makes })} label="Per serving" />

        {saved ? (
          <Pressable accessibilityRole="button" onPress={confirmDelete} style={styles.delete}>
            <Text maxFontSizeMultiplier={TEXT_GROWTH} style={styles.deleteText}>
              Delete this meal
            </Text>
          </Pressable>
        ) : (
          <Checkbox
            checked={alsoLog}
            label={`Also log 1 serving for ${SLOT_LABELS[when.slot].toLowerCase()}`}
            onChange={setAlsoLog}
          />
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title={saved ? 'Save changes' : 'Save meal'} disabled={!canSave} onPress={save} />
      </View>

      <PhotoSourceSheet
        visible={choosingPhoto}
        title="Change photo"
        onClose={() => setChoosingPhoto(false)}
        onPicked={(next) => {
          if (isNew(photo)) deletePhoto(photo);
          setPhoto(next);
          setChoosingPhoto(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nameCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
  },
  photo: {
    width: 64,
    height: 64,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: plateColors.backdrop,
  },
  nameField: {
    flex: 1,
    gap: 2,
  },
  nameLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.textMuted,
  },
  name: {
    padding: 0,
    fontFamily: fonts.bodyBold,
    fontSize: 18,
    color: colors.text,
  },
  makes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 64,
    paddingLeft: 18,
    paddingRight: 8,
  },
  makesLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.text,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  step: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  makesValue: {
    minWidth: 92,
    textAlign: 'center',
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.text,
  },
  delete: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  deleteText: {
    fontFamily: fonts.bodyBold,
    fontSize: 16,
    color: colors.danger,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
    backgroundColor: colors.surface,
  },
});
